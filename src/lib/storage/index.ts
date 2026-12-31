import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, CopyObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, integrations, type CloudinaryAccount } from "../env";
import { hmac, safeEqual } from "../tokens";
import type { SubmissionFile } from "@/db/schema";

/**
 * Upload storage. Files go straight from the browser to the provider; the portal
 * server only signs the upload and verifies it afterwards.
 *   images    → Cloudinary (optimised previews, resizing) — falls back to R2, then local disk
 *   videos    → Cloudflare R2 (no egress fees)             — falls back to Cloudinary, then local disk
 *   documents → Cloudflare R2                              — falls back to local disk
 * Override with STORAGE_IMAGE_PROVIDER / STORAGE_VIDEO_PROVIDER / STORAGE_DOCUMENT_PROVIDER.
 */
export type Provider = "cloudinary" | "r2" | "local";
export type FileKind = "image" | "video" | "document";

export type UploadTicket = {
  provider: Provider;
  method: "PUT" | "POST";
  url: string;
  headers?: Record<string, string>;
  fields?: Record<string, string>;
};

const configured = (p: Provider) => (p === "cloudinary" ? integrations.cloudinary() : p === "r2" ? integrations.r2() : true);

export function providerFor(kind: FileKind): Provider {
  const forced = env.storageRouting[kind] as Provider | undefined;
  if (forced && configured(forced) && !(forced === "cloudinary" && kind === "document")) return forced;
  const order: Provider[] =
    kind === "image" ? ["cloudinary", "r2", "local"] : kind === "video" ? ["r2", "cloudinary", "local"] : ["r2", "local"];
  return order.find(configured) ?? "local";
}

export function storageSummary() {
  return {
    image: providerFor("image"),
    video: providerFor("video"),
    document: providerFor("document"),
  };
}

// ---------- R2 ----------
let r2Client: S3Client | null = null;
function r2() {
  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${env.r2.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: env.r2.accessKeyId!, secretAccessKey: env.r2.secretAccessKey! },
      // Otherwise presigned PUTs carry the checksum of an empty body and real uploads can be rejected.
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }
  return r2Client;
}

// ---------- Cloudinary ----------
/** The account new uploads go to: CLOUDINARY_ACTIVE, or the first configured one. */
export function activeCloudinary(): CloudinaryAccount | undefined {
  const { accounts, active } = env.cloudinary;
  return accounts.find((a) => a.slot === active) ?? accounts[0];
}
const cloudinaryBase = (a: CloudinaryAccount) => `https://res.cloudinary.com/${a.cloudName}/`;
/** The account a stored file lives in, read from its delivery URL. */
const cloudinaryOwner = (deliveryUrl: string | null) => env.cloudinary.accounts.find((a) => deliveryUrl?.startsWith(cloudinaryBase(a)));

function cloudinarySign(account: CloudinaryAccount, params: Record<string, string | number>) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto.createHash("sha1").update(toSign + account.apiSecret).digest("hex");
}
const cloudinaryResource = (kind: FileKind) => (kind === "video" ? "video" : kind === "image" ? "image" : "raw");

// ---------- Local disk (demo) ----------
const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");
function localPath(key: string) {
  const p = path.normalize(path.join(LOCAL_ROOT, key));
  if (!p.startsWith(LOCAL_ROOT)) throw new Error("Invalid key");
  return p;
}
export function localToken(op: "put" | "get", key: string, exp: number, maxBytes = 0) {
  return hmac(`${op}:${key}:${exp}:${maxBytes}`);
}
export function verifyLocalToken(op: "put" | "get", key: string, exp: number, maxBytes: number, token: string) {
  if (!exp || exp < Date.now()) return false;
  return safeEqual(localToken(op, key, exp, maxBytes), token);
}
export { localPath, LOCAL_ROOT };

const safeName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .slice(-80) || "file";

export function storageKeyFor(submissionCode: string, fileId: string, filename: string) {
  return `submissions/${submissionCode}/${fileId}-${safeName(filename)}`;
}

/** Creates the direct-upload instructions the browser follows. */
export async function createUploadTicket(args: {
  provider: Provider;
  kind: FileKind;
  key: string;
  contentType: string;
  maxBytes: number;
}): Promise<UploadTicket> {
  const { provider, kind, key, contentType, maxBytes } = args;
  if (provider === "r2") {
    const url = await getSignedUrl(r2(), new PutObjectCommand({ Bucket: env.r2.bucket, Key: key, ContentType: contentType }), {
      expiresIn: 900,
    });
    return { provider, method: "PUT", url, headers: { "Content-Type": contentType } };
  }
  if (provider === "cloudinary") {
    const account = activeCloudinary();
    if (!account) throw new Error("Cloudinary is not configured");
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `${env.cloudinary.folder}/${key.replace(/\.[^./]+$/, "")}`;
    const params = { public_id: publicId, timestamp };
    return {
      provider,
      method: "POST",
      url: `https://api.cloudinary.com/v1_1/${account.cloudName}/${cloudinaryResource(kind)}/upload`,
      fields: { api_key: account.apiKey, timestamp: String(timestamp), public_id: publicId, signature: cloudinarySign(account, params) },
    };
  }
  const exp = Date.now() + 15 * 60_000;
  const t = localToken("put", key, exp, maxBytes);
  return {
    provider: "local",
    method: "PUT",
    url: `/api/local-upload/${key}?exp=${exp}&max=${maxBytes}&t=${t}`,
    headers: { "Content-Type": contentType },
  };
}

export type CloudinaryUploadResult = { public_id: string; version: number | string; signature: string; bytes: number; secure_url: string };

/**
 * Confirms the object exists and returns its real size. For Cloudinary the
 * response signature proves the result came from Cloudinary, not the browser.
 */
export async function verifyUpload(
  f: SubmissionFile,
  cloudinaryResult?: CloudinaryUploadResult,
): Promise<{ sizeBytes: number; storageKey?: string; deliveryUrl?: string }> {
  if (f.provider === "r2") {
    const head = await r2().send(new HeadObjectCommand({ Bucket: env.r2.bucket, Key: f.storageKey }));
    return { sizeBytes: Number(head.ContentLength ?? 0) };
  }
  if (f.provider === "cloudinary") {
    if (!cloudinaryResult) throw new Error("Missing Cloudinary upload result");
    // Check every account, so uploads in progress survive a change of CLOUDINARY_ACTIVE.
    const { public_id, version, signature, secure_url } = cloudinaryResult;
    const account = env.cloudinary.accounts.find((a) => safeEqual(cloudinarySign(a, { public_id, version }), signature));
    if (!account) throw new Error("Cloudinary signature mismatch");
    // The signature does not cover the URL, so make sure it points to the same account.
    if (!secure_url.startsWith(cloudinaryBase(account))) throw new Error("Cloudinary URL mismatch");
    return { sizeBytes: Number(cloudinaryResult.bytes), storageKey: cloudinaryResult.public_id, deliveryUrl: cloudinaryResult.secure_url };
  }
  const stat = await fs.stat(localPath(f.storageKey));
  return { sizeBytes: stat.size };
}

export async function deleteStored(f: Pick<SubmissionFile, "provider" | "storageKey" | "kind" | "deliveryUrl">) {
  try {
    if (f.provider === "r2") {
      await r2().send(new DeleteObjectCommand({ Bucket: env.r2.bucket, Key: f.storageKey }));
    } else if (f.provider === "cloudinary") {
      if (!f.deliveryUrl) return; // the upload was never completed
      const account = cloudinaryOwner(f.deliveryUrl);
      if (!account) throw new Error(`No Cloudinary keys for ${f.deliveryUrl}`);
      const timestamp = Math.floor(Date.now() / 1000);
      const body = new URLSearchParams({
        public_id: f.storageKey,
        timestamp: String(timestamp),
        api_key: account.apiKey,
        signature: cloudinarySign(account, { public_id: f.storageKey, timestamp }),
      });
      await fetch(`https://api.cloudinary.com/v1_1/${account.cloudName}/${cloudinaryResource(f.kind as FileKind)}/destroy`, {
        method: "POST",
        body,
      });
    } else {
      await fs.rm(localPath(f.storageKey), { force: true });
    }
  } catch (err) {
    console.error("deleteStored failed", err);
  }
}

/** Copies an approved file from the private bucket to the public one and returns its permanent URL. */
async function publishToPublicBucket(key: string) {
  const path = key.split("/").map(encodeURIComponent).join("/");
  await r2().send(new CopyObjectCommand({ Bucket: env.r2.publicBucket, Key: key, CopySource: `${env.r2.bucket}/${path}` }));
  return `${env.r2.publicBaseUrl!.replace(/\/$/, "")}/${path}`;
}

/** A URL to view or download the file. Private storage gets short-lived signed URLs. */
export async function fileUrl(f: SubmissionFile, opts: { forPublishing?: boolean; download?: boolean } = {}) {
  if (f.provider === "cloudinary") return f.deliveryUrl ?? "";
  if (f.provider === "r2") {
    if (opts.forPublishing && integrations.r2Public()) return publishToPublicBucket(f.storageKey);
    return getSignedUrl(
      r2(),
      new GetObjectCommand({
        Bucket: env.r2.bucket,
        Key: f.storageKey,
        ResponseContentDisposition: opts.download ? `attachment; filename="${f.filename.replace(/"/g, "")}"` : undefined,
      }),
      { expiresIn: opts.forPublishing ? 7 * 86400 : 3600 },
    );
  }
  const exp = Date.now() + (opts.forPublishing ? 30 * 86400_000 : 3600_000);
  const base = opts.forPublishing ? env.appUrl.replace(/\/$/, "") : "";
  return `${base}/api/local-file/${f.storageKey}?exp=${exp}&t=${localToken("get", f.storageKey, exp)}${opts.download ? "&dl=1" : ""}`;
}

/** Small preview for image grids (Cloudinary resizes on the fly). */
export async function thumbUrl(f: SubmissionFile) {
  if (f.provider === "cloudinary" && f.deliveryUrl && f.kind === "image") {
    return f.deliveryUrl.replace("/upload/", "/upload/c_fill,w_480,h_320,q_auto,f_auto/");
  }
  return fileUrl(f);
}
