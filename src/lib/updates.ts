// Server-side updates shipped with the code (src/updates/*.json, listed in src/updates/index.ts).
// Lets Claude change live project data without anyone importing a JSON file:
// commit an update file to main → Vercel redeploys → the next request applies it once.
// Each update is recorded in the `updates` collection (_id = update id) so it never runs twice.
// A project being edited (lock younger than LOCK_MS) is skipped and retried later.
import type { Db } from "mongodb";
import { LOCK_MS, type ProjectDoc } from "@/lib/access";
import { UPDATES } from "@/updates";
import { backupBefore, stampPid } from "@/lib/backup";

type Json = Record<string, unknown>;

export type UpdateOp =
  // shallow-merge object keys into json[path...] (creates objects as needed), e.g. daily labour
  | { op: "merge"; path: string[]; value: Json }
  // set json[path...] = value
  | { op: "set"; path: string[]; value: unknown }
  // merge fields into tasks R[] by task id
  | { op: "tasks"; set: Record<string, Json> }
  // set CODE:qty inside the task's `res` string (replace or append), e.g. NC per task
  | { op: "resQty"; code: string; values: Record<string, number> }
  // merge fields into the resource with this code (res[]), e.g. lim
  | { op: "resource"; code: string; set: Json }
  // append value to the array at json[path...] (creates it), e.g. a new baseline in bls
  | { op: "push"; path: string[]; value: unknown }
  // high-rise plan: merge fields into cells of hr.floors[id == floor] by cell code c (e.g. new outline p, area a)
  | { op: "hrCells"; floor: string; alt?: string[]; cells: Record<string, Json> }
  // plan layout: replace every cell of one floor. from[newIndex] = old index of the same cell (null = new cell); ticks (done, dd, hp)
  // follow the old index. groups = {activity code: new cell indexes} for the tasks on this floor. Throws (nothing saved) unless the
  // floor still has `expect` cells; does nothing if the floor already holds the new cells.
  | { op: "hrFloor"; floor: string; cells: Json[]; from: (number | null)[]; expect: number; groups: Record<string, number[]> }
  // plan layout: add floors / activities that do not exist yet (by id / code)
  | { op: "hrAddFloors"; floors: Json[] }
  | { op: "hrActs"; add: { k: string; n: string }[] }
  // merge fields into hr.floors by floor id
  | { op: "hrFloorSet"; floors: Record<string, Json> }
  // like "tasks", but only where the task's English name is still names[id]; notStarted = skip tasks with progress or an existing plan link
  | { op: "tasksIf"; set: Record<string, Json>; names: Record<string, string>; notStarted?: boolean }
  // planned total of one pile group (pl[].t); the driven count is not touched
  | { op: "plTotal"; lot: string; t: number }
  // replace text inside task names
  | { op: "renameTasks"; ids: number[]; replace: [string, string][] }
  // replace holiday ranges overlapping [a,b] by the given ranges (keeps hols[] and hol[] in step)
  | { op: "holidays"; remove: [number, number]; add: { a: number; b: number; n: string }[] }
  // move the per-lot pile rows (link ["L", [lot]], no work item) into one group right after the project row, with one
  // pile row for all lots (link ["L"]), like Bonita 4; links to the removed rows are dropped; optional new baseline
  | { op: "pilesToGroup"; group: string; row: string; s: number; f: number; res?: string; baseline?: string }
  // fixed plan dates by lot + work item name (W English part); throws (nothing saved) unless every item matches exactly one task.
  // dur = working days by the project calendar; dropBrokenPreds removes links the new dates break; baseline pushes a new bls entry
  | {
      op: "planByKey";
      // optional: dur (working days), ins, fix, preds (resolved by lot + work item; w "#pile" = pile row of the lot) -> task is linked, not fixed
      items: {
        lot: string;
        w: string;
        s: number;
        f: number;
        dur?: number;
        ins?: number;
        fix?: boolean;
        preds?: { lot?: string; w: string; t: string; g: number }[];
      }[];
      dropBrokenPreds?: boolean;
      addTasks?: Json[];
      baseline?: string;
    };
  // (alt: if no floor has this id, the first floor whose name n / short name s contains one of these, case-insensitive)

export type ProjectUpdate = {
  id: string;
  /** exact project _id, or */
  projectId?: string;
  /** case-insensitive substring(s) of the project name; the first one matching exactly one project wins */
  projectName?: string | string[];
  note?: string;
  /** only apply if the project is still at this rev (no edits since the update was prepared) */
  expectRev?: number;
  /** add a new project; an existing project (same id or same name) is never touched */
  create?: { id: string; name: string; json: Json };
  /** on a Vercel Preview: do not write; show the result as an in-memory overlay so it can be reviewed first (see previewOverlay) */
  previewOverlay?: boolean;
  ops: UpdateOp[];
};

const RETRY_MS = 5 * 60_000;
let lastRun = 0;
let running: Promise<void> | null = null;

/** Run pending updates at most once per RETRY_MS per server instance. Never throws. */
export function applyPendingUpdates(db: Db): Promise<void> {
  if (!UPDATES.length) return Promise.resolve();
  if (running) return running;
  if (Date.now() - lastRun < RETRY_MS) return Promise.resolve();
  lastRun = Date.now();
  running = run(db)
    .catch((e) => console.error("[updates]", e))
    .finally(() => {
      running = null;
    });
  return running;
}

async function run(db: Db) {
  const log = db.collection<{ _id: string } & Json>("updates");
  const done = new Set(
    (await log.find({ _id: { $in: UPDATES.map((u) => u.id) } }, { projection: { status: 1 } }).toArray())
      .filter((d) => d.status !== "retry")
      .map((d) => d._id),
  );
  for (const u of UPDATES) {
    if (done.has(u.id) || (u.previewOverlay && isPreview())) continue;
    try {
      const res = await applyOne(db, u);
      await log.updateOne({ _id: u.id }, { $set: { ...res, at: Date.now(), note: u.note || "" } }, { upsert: true });
    } catch (e) {
      await log.updateOne(
        { _id: u.id },
        { $set: { status: "error", error: String((e as Error)?.message || e), at: Date.now() } },
        { upsert: true },
      );
    }
  }
}

const isPreview = () => process.env.VERCEL_ENV === "preview";

/** Update waiting for review that touches this project, on a Vercel Preview only (Preview and Production share the database). */
export async function pendingOverlay(db: Db, doc: ProjectDoc): Promise<ProjectUpdate | null> {
  if (!isPreview()) return null;
  const name = `${doc.name || ""} | ${String((((doc.json || {}) as Json).info as Json)?.name || "")}`.toLowerCase();
  const alt = (((doc.json || {}) as Json).info as Json)?.alt === true;
  const u = UPDATES.find(
    (x) =>
      x.previewOverlay &&
      (x.projectId ? x.projectId === String(doc._id) : !alt && [x.projectName || []].flat().some((n) => name.includes(n.toLowerCase()))),
  );
  if (!u) return null;
  const ran = await db.collection<{ _id: string } & Json>("updates").findOne({ _id: u.id }, { projection: { status: 1 } });
  return ran?.status === "applied" ? null : u;
}

/** The project as it will look after the update; the stored document is never changed. */
export async function previewOverlay(db: Db, doc: ProjectDoc): Promise<ProjectDoc> {
  const u = await pendingOverlay(db, doc);
  if (!u) return doc;
  try {
    const json = structuredClone((doc.json || {}) as Json);
    u.ops.forEach((op) => applyOp(json, op));
    return { ...doc, json } as ProjectDoc;
  } catch (e) {
    console.error("[updates] overlay", u.id, e);
    return doc;
  }
}

async function createOne(db: Db, c: NonNullable<ProjectUpdate["create"]>): Promise<Json> {
  const col = db.collection<ProjectDoc>("projects");
  const same = await col.findOne({ $or: [{ _id: c.id }, { name: c.name }] }, { projection: { name: 1 } });
  if (same) return { status: "error", error: `project already exists: ${same._id} (${same.name}) – not changed` };
  await col.insertOne({
    _id: c.id,
    name: c.name,
    json: stampPid(c.json, c.id),
    rev: 1,
    lockedBy: null,
    lockedByName: null,
    lockedAt: null,
    updatedAt: Date.now(),
  });
  return { status: "applied", projectId: c.id, projectName: c.name, rev: 1, stats: ["created"] };
}

async function applyOne(db: Db, u: ProjectUpdate): Promise<Json> {
  if (u.create) return createOne(db, u.create);
  const col = db.collection<ProjectDoc>("projects");
  let doc: ProjectDoc | null = null;
  if (u.projectId) doc = await col.findOne({ _id: u.projectId });
  else if (u.projectName) {
    // json.info.alt = a trial / alternative copy of another project: never picked by name (use projectId)
    const all = (await col.find({ "json.info.alt": { $ne: true } }, { projection: { name: 1, "json.info.name": 1 } }).toArray()).map((p) => ({
      _id: p._id,
      name: `${p.name || ""} | ${String(((p.json as Json)?.info as Json)?.name || "")}`,
    }));
    const names = Array.isArray(u.projectName) ? u.projectName : [u.projectName];
    for (const nm of names) {
      const q = nm.toLowerCase();
      const hits = all.filter((p) => String(p.name || "").toLowerCase().includes(q));
      if (hits.length === 1) {
        doc = await col.findOne({ _id: hits[0]._id });
        break;
      }
    }
    if (!doc) {
      return { status: "error", error: `projectName ${JSON.stringify(u.projectName)} did not match exactly one project` };
    }
  }
  if (!doc) return { status: "error", error: "project not found" };

  for (let attempt = 0; attempt < 3; attempt++) {
    if (doc.lockedAt && Date.now() - doc.lockedAt < LOCK_MS) {
      return { status: "retry", reason: `locked by ${doc.lockedByName || doc.lockedBy}` };
    }
    if (u.expectRev != null && doc.rev !== u.expectRev) {
      return { status: "error", error: `project changed since the update was prepared (rev ${doc.rev}, expected ${u.expectRev})` };
    }
    const json = structuredClone((doc.json || {}) as Json);
    const stats = u.ops.map((op) => applyOp(json, op));
    await backupBefore(db, doc, "update", `update:${u.id}`, json);
    const ok = await col.findOneAndUpdate(
      { _id: doc._id, rev: doc.rev },
      { $set: { json, updatedAt: Date.now() }, $inc: { rev: 1 } },
      { returnDocument: "after" },
    );
    if (ok) return { status: "applied", projectId: doc._id, projectName: doc.name, rev: ok.rev, stats };
    doc = await col.findOne({ _id: doc._id });
    if (!doc) return { status: "error", error: "project vanished" };
  }
  return { status: "retry", reason: "rev conflict" };
}

function walk(json: Json, path: string[]): Json {
  let o = json;
  for (const k of path) {
    if (o[k] == null || typeof o[k] !== "object") o[k] = {};
    o = o[k] as Json;
  }
  return o;
}

type Cal = { idx: (d: number) => number };
function calendar(json: Json): Cal {
  const info = (json.info || {}) as Json;
  const wd = +(info.wd as number) || 7;
  const h = new Set<number>();
  for (const x of ((json.hols as Json[]) || []) as { a: number; b: number }[]) for (let d = x.a; d <= x.b && d - x.a < 400; d++) h.add(d);
  const B0 = (+(info.start as number) || 20000) - 1500;
  const N = 4400;
  const IDX = new Int32Array(N);
  let k = 0;
  for (let d = 0; d < N; d++) {
    const day = B0 + d;
    const w = new Date(day * 864e5).getUTCDay();
    let ok = !h.has(day);
    if (wd <= 6 && w === 0) ok = false;
    if (wd <= 5 && w === 6) ok = false;
    IDX[d] = k;
    if (ok) k++;
  }
  return { idx: (d: number) => IDX[d - B0] };
}
const normW = (s: unknown) =>
  String(s || "").split(" / ")[0].replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toLowerCase();

function planByKey(json: Json, op: Extract<UpdateOp, { op: "planByKey" }>): string {
  const R = (Array.isArray(json.R) ? json.R : []) as Json[];
  const W = ((Array.isArray(json.W) ? json.W : []) as unknown[]).map(normW);
  const cal = calendar(json);
  const lotOf = (r: Json, lot: string) =>
    r.lot === lot || (Array.isArray(r.lot) && (r.lot as string[]).includes(lot));
  const miss: string[] = [];
  const hit = new Set<Json>();
  // work item by the W list name, or (W renamed since) by the task's own name; "#pile" = the lot's pile row
  const find = (lot: string, wName: string) => {
    if (wName === "#pile")
      return R.filter(
        (r) => !r.sum && r.wt == null && Array.isArray(r.link) && r.link[0] === "L" && ((r.link[1] as string[]) || []).includes(lot),
      );
    const w = normW(wName);
    return R.filter(
      (r) => !r.sum && r.wt != null && (W[r.wt as number] === w || normW(r.name) === w) && lotOf(r, lot),
    );
  };
  const todo: [Json, (typeof op.items)[number]][] = [];
  for (const it of op.items) {
    const m = find(it.lot, it.w);
    if (m.length !== 1 || hit.has(m[0])) {
      miss.push(`${it.lot}/${it.w}: ${m.length}`);
      continue;
    }
    hit.add(m[0]);
    todo.push([m[0], it]);
  }
  for (const [, it] of todo)
    for (const p of it.preds || []) {
      const m = find(p.lot || it.lot, p.w);
      if (m.length !== 1) miss.push(`pred ${p.lot || it.lot}/${p.w}: ${m.length}`);
    }
  if (!miss.length)
    for (const [r, it] of todo) {
      const s0 = cal.idx(it.s);
      const f0 = cal.idx(it.f + 1); // first working index after the finish day
      r.ins = it.ins ?? it.s;
      r.bs = it.s;
      r.bf = it.f;
      r.dur = it.dur ?? Math.max(1, f0 - s0);
      if (it.preds) {
        r.pred = it.preds
          .map((p) => `${find(p.lot || it.lot, p.w)[0].id}${p.t}${p.g < 0 ? "" : "+"}${p.g}`)
          .join("; ");
        r.fix = it.fix ?? false;
      } else r.fix = it.fix ?? true;
    }
  if (miss.length) throw new Error(`planByKey: no unique match for ${miss.slice(0, 8).join("; ")}${miss.length > 8 ? ` (+${miss.length - 8})` : ""}`);
  let dropped = 0;
  if (op.dropBrokenPreds) {
    const byId = new Map(R.map((r) => [String(r.id), r]));
    const se = (r: Json) => {
      if (!r.ins) return null;
      const s = cal.idx(r.ins as number);
      return { s, f: s + (+(r.dur as number) || 0) };
    };
    for (const r of hit) {
      const me = se(r);
      if (!me || !r.pred) continue;
      const keep: string[] = [];
      for (const raw of String(r.pred).split(/[;,]/)) {
        const t = raw.trim();
        if (!t) continue;
        const m = /^(\d+)\s*(FS|SS|FF|SF)?\s*([+-]\s*\d+)?/i.exec(t);
        const p = m && byId.get(m[1]);
        const ps = p && !p.sum ? se(p) : null;
        if (!m || !ps) {
          keep.push(t);
          continue;
        }
        const ty = (m[2] || "FS").toUpperCase();
        const g = m[3] ? +m[3].replace(/\s/g, "") : 0;
        const d = me.f - me.s;
        const c = ty === "FS" ? ps.f + g : ty === "SS" ? ps.s + g : ty === "FF" ? ps.f + g - d : ps.s + g - d;
        if (c > me.s) dropped++;
        else keep.push(t);
      }
      r.pred = keep.join("; ");
    }
  }
  let added = 0;
  if (op.addTasks?.length) {
    let id = Math.max(0, ...R.map((r) => +(r.id as number) || 0));
    for (const t of op.addTasks) {
      R.push({ pct: 0, note: "", af: 0, as: 0, link: null, pred: "", res: "", ...t, id: ++id });
      added++;
    }
  }
  if (op.baseline) {
    // summary dates from children (by outline level), then a new baseline entry from bs/bf
    const n = R.length;
    for (let i = n - 1; i >= 0; i--) {
      const r = R[i];
      if (!(i < n - 1 && (R[i + 1].lv as number) > (r.lv as number))) continue;
      let a = Infinity,
        b = -Infinity;
      for (let j = i + 1; j < n && (R[j].lv as number) > (r.lv as number); j++) {
        if (R[j].bs) a = Math.min(a, R[j].bs as number);
        if (R[j].bf) b = Math.max(b, R[j].bf as number);
      }
      if (a < Infinity) {
        r.bs = a;
        r.ins = a;
        r.bf = b;
      }
    }
    const m: Record<string, [number, number]> = {};
    for (const r of R) if (r.bs && r.bf) m[String(r.id)] = [r.bs as number, r.bf as number];
    const bls = (Array.isArray(json.bls) ? json.bls : (json.bls = [])) as Json[];
    const nb = Math.max(0, ...bls.map((x) => +(x.n as number) || 0)) + 1;
    bls.push({ n: nb, d: (json.info as Json)?.status ?? 0, t: op.baseline, m });
  }
  return `planByKey: ${hit.size}/${op.items.length} tasks, ${dropped} broken links dropped, ${added} added${op.baseline ? ", baseline pushed" : ""}`;
}

function pushBaseline(json: Json, title: string) {
  const R = (Array.isArray(json.R) ? json.R : []) as Json[];
  const n = R.length;
  for (let i = n - 1; i >= 0; i--) {
    const r = R[i];
    if (!(i < n - 1 && (R[i + 1].lv as number) > (r.lv as number))) continue;
    let a = Infinity,
      b = -Infinity;
    for (let j = i + 1; j < n && (R[j].lv as number) > (r.lv as number); j++) {
      if (R[j].bs) a = Math.min(a, R[j].bs as number);
      if (R[j].bf) b = Math.max(b, R[j].bf as number);
    }
    if (a < Infinity) {
      r.bs = a;
      r.ins = a;
      r.bf = b;
    }
  }
  const m: Record<string, [number, number]> = {};
  for (const r of R) if (r.bs && r.bf) m[String(r.id)] = [r.bs as number, r.bf as number];
  const bls = (Array.isArray(json.bls) ? json.bls : (json.bls = [])) as Json[];
  const nb = Math.max(0, ...bls.map((x) => +(x.n as number) || 0)) + 1;
  bls.push({ n: nb, d: (json.info as Json)?.status ?? 0, t: title, m });
}

function pilesToGroup(json: Json, op: Extract<UpdateOp, { op: "pilesToGroup" }>): string {
  const R = (Array.isArray(json.R) ? json.R : []) as Json[];
  const isPile = (r: Json) => !r.sum && r.wt == null && Array.isArray(r.link) && r.link[0] === "L" && Array.isArray(r.link[1]);
  const gone = R.filter(isPile);
  if (!gone.length) throw new Error("pilesToGroup: no per-lot pile rows found");
  const ids = new Set(gone.map((r) => String(r.id)));
  const keep = R.filter((r) => !isPile(r));
  let dropped = 0;
  for (const r of keep) {
    if (!r.pred) continue;
    const parts = String(r.pred)
      .split(/[;,]/)
      .map((x) => x.trim())
      .filter(Boolean);
    const ok = parts.filter((t) => !ids.has((/^(\d+)/.exec(t) || [])[1] || ""));
    dropped += parts.length - ok.length;
    r.pred = ok.join("; ");
  }
  const cal = calendar(json);
  let id = Math.max(0, ...R.map((r) => +(r.id as number) || 0));
  const dur = Math.max(1, cal.idx(op.f + 1) - cal.idx(op.s));
  const rows: Json[] = [
    { id: ++id, lv: 2, name: op.group, dur: 0, pred: "", res: "", pct: 0, note: "", bs: op.s, bf: op.f, ins: op.s, af: 0, link: null, as: 0, sum: true, mile: false },
    { id: ++id, lv: 3, name: op.row, dur, pred: "", res: op.res || "", pct: 0, note: "", bs: op.s, bf: op.f, ins: op.s, af: 0, link: ["L"], as: 0, sum: false, mile: false, fix: true },
  ];
  const at = keep.findIndex((r) => (r.lv as number) === 1);
  keep.splice(at + 1, 0, ...rows);
  json.R = keep;
  if (op.baseline) pushBaseline(json, op.baseline);
  return `pilesToGroup: ${gone.length} pile rows moved into one, ${dropped} links dropped${op.baseline ? ", baseline pushed" : ""}`;
}

function holidays(json: Json, op: Extract<UpdateOp, { op: "holidays" }>): string {
  let hols = (Array.isArray(json.hols) ? json.hols : null) as { a: number; b: number; n: string }[] | null;
  if (!hols) {
    const a = ((json.hol as number[]) || []).slice().sort((x, y) => x - y);
    hols = [];
    for (const d of a) {
      const l = hols[hols.length - 1];
      if (l && d === l.b + 1) l.b = d;
      else hols.push({ a: d, b: d, n: "Holiday" });
    }
  }
  const [x, y] = op.remove;
  const kept = hols.filter((h) => h.b < x || h.a > y);
  const out = [...kept, ...op.add].sort((p, q) => p.a - q.a);
  json.hols = out;
  const hol: number[] = [];
  for (const h of out) for (let d = h.a; d <= h.b; d++) hol.push(d);
  json.hol = hol;
  return `holidays: ${hols.length - kept.length} removed, ${op.add.length} added`;
}

const floorsOf = (json: Json) => (Array.isArray((json.hr as Json)?.floors) ? (json.hr as Json).floors : []) as Json[];

function hrFloor(json: Json, op: Extract<UpdateOp, { op: "hrFloor" }>): string {
  const f = floorsOf(json).find((x) => x.id === op.floor);
  if (!f) throw new Error(`hrFloor ${op.floor}: floor not found`);
  const old = (Array.isArray(f.c) ? f.c : []) as Json[];
  const same = (a: Json[], b: Json[]) => a.length === b.length && a.every((c, i) => c.n === b[i].n);
  if (same(old, op.cells)) return `hrFloor ${op.floor}: already up to date`;
  if (old.length !== op.expect) throw new Error(`hrFloor ${op.floor}: ${old.length} cells, expected ${op.expect}`);
  const to = new Map<string, string>();
  op.from.forEach((o, i) => o != null && to.set(String(o), String(i)));
  let lost = 0;
  for (const r of ((json.R as Json[]) || []).filter((x) => x.hf === op.floor && x.hm)) {
    const g = op.groups[String(r.hk)];
    if (!g) throw new Error(`hrFloor ${op.floor}: no cells given for activity ${r.hk}`);
    r.hm = g;
    const k = `t${r.id}`;
    const d = (json.done as Record<string, string[]>)?.[k];
    if (Array.isArray(d)) {
      const n = d.map((i) => to.get(String(i))).filter((i): i is string => i != null);
      lost += d.length - n.length;
      (json.done as Record<string, string[]>)[k] = n;
    }
    for (const key of ["dd", "hp"]) {
      const m = (json[key] as Record<string, Json>)?.[k];
      if (m) (json[key] as Record<string, Json>)[k] = Object.fromEntries(Object.entries(m).flatMap(([i, v]) => (to.has(i) ? [[to.get(i), v]] : [])));
    }
  }
  f.c = op.cells;
  return `hrFloor ${op.floor}: ${old.length} -> ${op.cells.length} cells, ${lost} ticks without a cell`;
}

export function applyOp(json: Json, op: UpdateOp): string {
  switch (op.op) {
    case "merge": {
      const o = walk(json, op.path);
      Object.assign(o, op.value);
      return `merge ${op.path.join(".")}: ${Object.keys(op.value).length} keys`;
    }
    case "set": {
      if (!op.path.length) return "set: empty path";
      const o = walk(json, op.path.slice(0, -1));
      o[op.path[op.path.length - 1]] = op.value;
      return `set ${op.path.join(".")}`;
    }
    case "tasks": {
      const R = (Array.isArray(json.R) ? json.R : []) as Json[];
      const by = new Map(R.map((r) => [String(r.id), r]));
      let n = 0;
      for (const [id, f] of Object.entries(op.set)) {
        const r = by.get(id);
        if (r) {
          Object.assign(r, f);
          n++;
        }
      }
      return `tasks: ${n}/${Object.keys(op.set).length}`;
    }
    case "resQty": {
      const R = (Array.isArray(json.R) ? json.R : []) as Json[];
      const by = new Map(R.map((r) => [String(r.id), r]));
      const code = op.code.replace(/[^A-Za-z0-9_]/g, "");
      const re = new RegExp(`(^|;)\\s*${code}\\s*:\\s*[\\d.]+`);
      let n = 0;
      for (const [id, q] of Object.entries(op.values)) {
        const r = by.get(id);
        if (!r) continue;
        const s = String(r.res || "");
        r.res = re.test(s)
          ? s.replace(re, (_m, p1) => `${p1}${p1 ? " " : ""}${code}:${q}`)
          : s.trim()
            ? `${s.trim()}; ${code}:${q}`
            : `${code}:${q}`;
        n++;
      }
      return `resQty ${code}: ${n}/${Object.keys(op.values).length}`;
    }
    case "push": {
      if (!op.path.length) return "push: empty path";
      const o = walk(json, op.path.slice(0, -1));
      const k = op.path[op.path.length - 1];
      if (!Array.isArray(o[k])) o[k] = [];
      (o[k] as unknown[]).push(op.value);
      return `push ${op.path.join(".")}`;
    }
    case "hrCells": {
      const floors = (Array.isArray((json.hr as Json)?.floors) ? (json.hr as Json).floors : []) as Json[];
      const alt = (op.alt || []).map((a) => a.toLowerCase());
      const f =
        floors.find((x) => x.id === op.floor) ||
        floors.find((x) => alt.some((a) => `${x.n || ""} ${x.s || ""}`.toLowerCase().includes(a)));
      if (!f) return `hrCells ${op.floor}: floor not found`;
      const cells = (Array.isArray(f.c) ? f.c : []) as Json[];
      let n = 0;
      for (const [code, set] of Object.entries(op.cells)) {
        const c = cells.find((x) => x.c === code);
        if (c) {
          Object.assign(c, set);
          n++;
        }
      }
      return `hrCells ${op.floor}: ${n}/${Object.keys(op.cells).length}`;
    }
    case "hrFloor":
      return hrFloor(json, op);
    case "hrAddFloors": {
      const fl = floorsOf(json);
      const add = op.floors.filter((x) => !fl.some((f) => f.id === x.id));
      fl.push(...add);
      return `hrAddFloors: ${add.length}/${op.floors.length}`;
    }
    case "hrActs": {
      const a = ((json.hr as Json)?.acts || []) as Json[];
      const add = op.add.filter((x) => !a.some((y) => y.k === x.k));
      a.push(...add);
      return `hrActs: ${add.length}/${op.add.length}`;
    }
    case "hrFloorSet": {
      let n = 0;
      for (const f of floorsOf(json)) {
        const s = op.floors[String(f.id)];
        if (s) {
          Object.assign(f, s);
          n++;
        }
      }
      return `hrFloorSet: ${n}/${Object.keys(op.floors).length}`;
    }
    case "tasksIf": {
      const skip: string[] = [];
      const by = new Map(((json.R as Json[]) || []).map((r) => [String(r.id), r]));
      for (const [id, f] of Object.entries(op.set)) {
        const r = by.get(id);
        if (!r || normW(r.name) !== normW(op.names[id]) || (op.notStarted && ((+(r.pct as number) || 0) > 0 || r.hf || r.as))) skip.push(id);
        else Object.assign(r, f);
      }
      return `tasksIf: ${Object.keys(op.set).length - skip.length}/${Object.keys(op.set).length}${skip.length ? `, skipped ${skip.join(",")}` : ""}`;
    }
    case "plTotal": {
      const p = ((json.pl as Json[]) || []).find((x) => x.n === op.lot);
      if (!p) return `plTotal ${op.lot}: not found`;
      const was = p.t;
      p.t = op.t;
      return `plTotal ${op.lot}: ${was} -> ${op.t}, driven ${p.d}`;
    }
    case "renameTasks": {
      let n = 0;
      for (const r of (json.R as Json[]) || [])
        if (op.ids.includes(+(r.id as number))) {
          const s = op.replace.reduce((t, [a, b]) => t.replace(a, b), String(r.name || ""));
          if (s !== r.name) n++;
          r.name = s;
        }
      return `renameTasks: ${n}`;
    }
    case "holidays":
      return holidays(json, op);
    case "pilesToGroup":
      return pilesToGroup(json, op);
    case "planByKey":
      return planByKey(json, op);
    case "resource": {
      const list = (Array.isArray(json.res) ? json.res : []) as Json[];
      const r = list.find((x) => x.code === op.code);
      if (!r) return `resource ${op.code}: not found`;
      Object.assign(r, op.set);
      return `resource ${op.code}: updated`;
    }
  }
}
