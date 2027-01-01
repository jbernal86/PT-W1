import { Env, HubError, hmacHex, json, safeEqual, sha256Hex } from "./util";

const COOKIE = "hub_s";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 8;

function ownerKey(env: Env): string {
  const key = env.HUB_OWNER_KEY ?? "";
  // Fail closed: with no passphrase set, nobody gets in.
  if (key.length < 12) throw new HubError("The hub passphrase isn't set yet. Set HUB_OWNER_KEY (12+ characters).", 503);
  return key;
}

async function signingKey(env: Env): Promise<string> {
  // Derived from the passphrase, so changing the passphrase signs everyone out.
  return hmacHex(ownerKey(env), "ai-hub-session-v1");
}

function readCookie(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return null;
}

export async function isOwner(request: Request, env: Env): Promise<boolean> {
  const value = readCookie(request);
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  let key: string;
  try {
    key = await signingKey(env);
  } catch {
    return false;
  }
  return safeEqual(await hmacHex(key, exp), sig);
}

function cookieHeader(request: Request, value: string, maxAgeSeconds: number): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}

export async function login(request: Request, env: Env): Promise<Response> {
  const key = ownerKey(env);
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const now = Date.now();

  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at > ?")
    .bind(ip, now - WINDOW_MS)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_FAILS) {
    return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
  }

  const body = (await request.json().catch(() => ({}))) as { key?: unknown };
  const given = typeof body.key === "string" ? body.key : "";
  // Compare digests so length and content don't leak through timing.
  const ok = safeEqual(await sha256Hex(given), await sha256Hex(key));
  if (!ok) {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO login_attempts (ip, at) VALUES (?, ?)").bind(ip, now),
      env.DB.prepare("DELETE FROM login_attempts WHERE at < ?").bind(now - WINDOW_MS),
    ]);
    return json({ error: "That passphrase didn't match." }, 401);
  }

  const exp = String(now + SESSION_MS);
  const sig = await hmacHex(await signingKey(env), exp);
  return json({ ok: true }, 200, { "set-cookie": cookieHeader(request, `${exp}.${sig}`, SESSION_MS / 1000) });
}

export function logout(request: Request): Response {
  return json({ ok: true }, 200, { "set-cookie": cookieHeader(request, "", 0) });
}

/** Blocks cross-site writes: a browser always sends Origin on these, and it must be ours. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
