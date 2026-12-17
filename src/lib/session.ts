import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { AppError, roles, type Role } from "./workflow";

const cookieName = "request_desk_session";
const maxAge = 7 * 24 * 60 * 60;
const localKey = randomBytes(32);
const sessionSchema = z.strictObject({ workspace: z.uuid(), role: z.enum(roles), expires: z.number().int() });
export type Session = z.infer<typeof sessionSchema>;

function signature(payload: string) {
  const secret = process.env.SESSION_SECRET;
  if ((process.env.VERCEL || secret) && (!secret || secret.length < 32)) {
    throw new AppError(503, "SESSION_CONFIGURATION", "The workspace session needs to be configured.");
  }
  return createHmac("sha256", secret || localKey).update(payload).digest();
}

export function startSession(role: Role = "creator"): Session {
  return { workspace: randomUUID(), role, expires: Math.floor(Date.now() / 1000) + maxAge };
}

export function actorId(session: Session) {
  return `${session.workspace}:${session.role}`;
}

export async function readSession(): Promise<Session | null> {
  const token = (await cookies()).get(cookieName)?.value;
  const [payload, mac, extra] = token?.split(".") ?? [];
  if (!payload || !mac || extra !== undefined) return null;
  const actual = Buffer.from(mac, "base64url");
  const expected = signature(payload);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const result = sessionSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return result.success && result.data.expires > Date.now() / 1000 ? result.data : null;
  } catch {
    return null;
  }
}

export async function requireSession() {
  const session = await readSession();
  if (!session) throw new AppError(401, "SESSION_REQUIRED", "Open your demo workspace to continue.");
  return session;
}

export async function writeSession(session: Session) {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  (await cookies()).set(cookieName, `${payload}.${signature(payload).toString("base64url")}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: Math.max(0, session.expires - Math.floor(Date.now() / 1000)),
  });
}
