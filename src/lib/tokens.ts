import crypto from "node:crypto";
import { env } from "./env";

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
export const hmac = (value: string) => crypto.createHmac("sha256", env.appSecret).update(value).digest("base64url");

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Public tracking code such as P24-7KX4Q2 (no 0/O/1/I to avoid confusion). */
export function trackingCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `P24-${out}`;
}

export const ipHash = (ip: string) => sha256(`${env.appSecret}:${ip}`).slice(0, 32);
