import type { Db, Document } from "mongodb";

export type Role = "xem" | "member" | "sua" | "admin";

export const ROLES: Role[] = ["xem", "member", "sua", "admin"];

export type ProjectDoc = {
  _id: string;
  name: string;
  json: unknown;
  rev: number;
  lockedBy?: string | null;
  lockedByName?: string | null;
  lockedAt?: number | null;
  updatedAt?: number;
};

export type ProjectLock = {
  lockedBy: string | null;
  lockedByName: string | null;
  lockedAt: number | null;
};

export const LOCK_MS = 60_000;

export function lockFrom(doc: Document | null): ProjectLock {
  if (!doc) return { lockedBy: null, lockedByName: null, lockedAt: null };
  const at = doc.lockedAt ? Number(doc.lockedAt) : 0;
  if (!doc.lockedBy || Date.now() - at > LOCK_MS) {
    return { lockedBy: null, lockedByName: null, lockedAt: null };
  }
  return {
    lockedBy: String(doc.lockedBy),
    lockedByName: doc.lockedByName ? String(doc.lockedByName) : null,
    lockedAt: at,
  };
}

export function jsonToString(json: unknown): string {
  return typeof json === "string" ? json : JSON.stringify(json);
}

export async function roleFor(
  db: Db,
  userId: string,
  isAdmin: boolean,
  projectId: string,
  quickLogin = false,
): Promise<Role | null> {
  if (isAdmin) return "admin";
  if (quickLogin) return "member";
  const m = await db.collection("members").findOne({ projectId, userId });
  if (!m?.role) return null;
  if (m.role === "admin" || m.role === "sua" || m.role === "member" || m.role === "xem") {
    return m.role;
  }
  return null;
}

export function canWrite(role: Role | null): boolean {
  return role === "sua" || role === "admin" || role === "member";
}

export function canWriteFull(role: Role | null): boolean {
  return role === "sua" || role === "admin";
}

export function asProjectJson(json: unknown): Record<string, unknown> {
  if (typeof json === "string") {
    try {
      const v = JSON.parse(json);
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }
  if (json && typeof json === "object") return json as Record<string, unknown>;
  return {};
}

/** Member chỉ được ghi tick mặt bằng (`done`), ngày xong (`dd`) và bảng ép cọc (`piles`) và số cọc lũy kế từng lô (`pl[].d`); không đụng Gantt. */
export function mergeMemberJson(current: unknown, incoming: unknown) {
  const cur = asProjectJson(current);
  const inc = asProjectJson(incoming);
  return {
    ...cur,
    done: inc.done ?? cur.done,
    dd: inc.dd ?? cur.dd,
    piles: inc.piles ?? cur.piles,
    pl: mergeLotCumulative(cur.pl, inc.pl),
  };
}

/** Member chỉ cập nhật số cọc lũy kế (`d`) của các lô đã có; tên lô và tổng cọc giữ nguyên. */
function mergeLotCumulative(current: unknown, incoming: unknown) {
  if (!Array.isArray(current) || !Array.isArray(incoming)) return current;
  const key = (v: unknown) => String(v ?? "").trim().toLowerCase();
  return current.map((lot) => {
    const l = lot as { n?: unknown; t?: unknown; d?: unknown };
    const m = (incoming as { n?: unknown; d?: unknown }[]).find((x) => x && key(x.n) === key(l.n));
    const d = Number(m?.d);
    if (!m || !Number.isFinite(d) || d < 0) return lot;
    const t = Number(l.t);
    return { ...l, d: Math.round(t > 0 ? Math.min(d, t) : d) };
  });
}

export function canDelete(role: Role | null): boolean {
  return role === "admin";
}

/** Kỹ sư (member) và người xem (xem) không thấy đơn giá / giá trị BOQ: bỏ `p` của từng dòng và giá trị các Bill khác, đánh dấu `np`. */
export function stripBoqMoney(json: unknown): unknown {
  const isStr = typeof json === "string";
  if (isStr && !(json as string).includes('"boq"')) return json;
  let o: Record<string, unknown>;
  try {
    o = isStr ? JSON.parse(json as string) : (json as Record<string, unknown>);
  } catch {
    return json;
  }
  const boq = o && (o.boq as Record<string, unknown> | undefined);
  if (!boq || typeof boq !== "object") return json;
  const bills = Array.isArray(boq.bills) ? (boq.bills as Record<string, unknown>[]) : [];
  const out = {
    ...o,
    boq: {
      ...boq,
      np: 1,
      bills: bills.map((b) => ({
        ...b,
        L: Array.isArray(b.L)
          ? (b.L as Record<string, unknown>[]).map((l) => {
              const { p: _p, ...rest } = l;
              void _p;
              return rest;
            })
          : b.L,
      })),
      other: Array.isArray(boq.other)
        ? (boq.other as Record<string, unknown>[]).map((x) => {
            const { a: _a, ...rest } = x;
            void _a;
            return rest;
          })
        : boq.other,
    },
  };
  return isStr ? JSON.stringify(out) : out;
}

export function publicProject(doc: Document, role?: Role | null) {
  const lock = lockFrom(doc);
  const hideMoney = role === "member" || role === "xem" || !role;
  return {
    id: String(doc._id),
    name: String(doc.name || "Project"),
    json: hideMoney ? stripBoqMoney(doc.json) : doc.json,
    rev: Number(doc.rev || 0),
    lock,
    updatedAt: doc.updatedAt ? Number(doc.updatedAt) : 0,
    role: role || undefined,
  };
}
