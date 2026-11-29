import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongo";
import { applyPendingUpdates } from "@/lib/updates";
import { requireUser } from "@/lib/session";
import { stampPid } from "@/lib/backup";
import {
  lockFrom,
  publicProject,
  type ProjectDoc,
  type Role,
} from "@/lib/access";

// ?meta=1 → list without the heavy `json` (name, rev, role, lock only).
// The page polls this and downloads one project's json only when its rev changed.
function metaProject(doc: ProjectDoc, role: Role | "member" | "xem") {
  return {
    id: String(doc._id),
    name: String(doc.name || "Project"),
    rev: Number(doc.rev || 0),
    lock: lockFrom(doc),
    updatedAt: doc.updatedAt ? Number(doc.updatedAt) : 0,
    role: role || undefined,
  };
}

export async function GET(req: Request) {
  const r = await requireUser();
  if ("error" in r) return r.error;
  const meta = new URL(req.url).searchParams.get("meta") === "1";
  const opts = meta ? { projection: { json: 0 } } : {};
  const db = await getDb();
  await applyPendingUpdates(db);
  const col = db.collection<ProjectDoc>("projects");
  const out = (doc: ProjectDoc, role: Role | "member" | "xem") =>
    meta ? metaProject(doc, role) : publicProject(doc, role);
  if (r.user.quickLogin && !r.user.isAdmin) {
    const docs = await col.find({}, opts).toArray();
    return NextResponse.json({
      projects: docs.map((doc) => out(doc, "member")),
    });
  }
  const members = await db
    .collection("members")
    .find({ userId: r.user.id })
    .toArray();
  const roleBy = Object.fromEntries(
    members.map((m) => [String(m.projectId), m.role as Role]),
  );
  let ids: string[] | null = null;
  if (!r.user.isAdmin) {
    ids = members.map((m) => String(m.projectId));
    if (!ids.length) return NextResponse.json({ projects: [] });
  }
  const docs = ids
    ? await col.find({ _id: { $in: ids } }, opts).toArray()
    : await col.find({}, opts).toArray();
  return NextResponse.json({
    projects: docs.map((doc) =>
      out(doc, r.user.isAdmin ? "admin" : roleBy[String(doc._id)] || "xem"),
    ),
  });
}

export async function POST(req: Request) {
  const r = await requireUser();
  if ("error" in r) return r.error;
  const body = await req.json().catch(() => null);
  const name = String(body?.name || "").trim();
  const json = body?.json;
  if (!name || json == null) {
    return NextResponse.json({ error: "Missing name or data" }, { status: 400 });
  }
  const db = await getDb();
  const col = db.collection<ProjectDoc>("projects");
  if (!r.user.isAdmin) {
    const anyWrite = await db.collection("members").findOne({
      userId: r.user.id,
      role: { $in: ["sua", "admin"] },
    });
    if (!anyWrite) {
      return NextResponse.json({ error: "No permission to create projects" }, { status: 403 });
    }
  }
  const id = "p" + Date.now().toString(36);
  const now = Date.now();
  const doc = {
    _id: id,
    name,
    json: stampPid(json, id),
    rev: 1,
    lockedBy: r.user.id,
    lockedByName: r.user.name || r.user.email,
    lockedAt: now,
    updatedAt: now,
  };
  await col.insertOne(doc);
  const role: Role = r.user.isAdmin ? "admin" : "sua";
  await db.collection("members").updateOne(
    { projectId: id, userId: r.user.id },
    { $set: { projectId: id, userId: r.user.id, role } },
    { upsert: true },
  );
  return NextResponse.json(publicProject(doc, role), { status: 201 });
}
