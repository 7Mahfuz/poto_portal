import { env, integrations } from "./env";

/** Verifies a Cloudflare Turnstile token. Passes automatically when Turnstile is not configured. */
export async function verifyTurnstile(token: string | null | undefined, ip?: string) {
  if (!integrations.turnstile()) return true;
  if (!token) return false;
  const body = new URLSearchParams({ secret: env.turnstile.secretKey!, response: token });
  if (ip && ip !== "local") body.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const data = (await res.json()) as { success?: boolean };
  return !!data.success;
}
