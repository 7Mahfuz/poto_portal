/**
 * All configuration comes from environment variables (see .env.example).
 * Every integration is optional: without keys the portal falls back to local
 * demo behaviour (embedded Postgres, files on disk, emails logged to the Outbox).
 */
const v = (name: string) => {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
};

export type CloudinaryAccount = { slot: "1" | "2"; cloudName: string; apiKey: string; apiSecret: string };
/** An account counts only when all three of its values are set. */
const cloudinaryAccount = (slot: "1" | "2", prefix: string): CloudinaryAccount[] => {
  const cloudName = v(`${prefix}_CLOUD_NAME`);
  const apiKey = v(`${prefix}_API_KEY`);
  const apiSecret = v(`${prefix}_API_SECRET`);
  return cloudName && apiKey && apiSecret ? [{ slot, cloudName, apiKey, apiSecret }] : [];
};

export const env = {
  appUrl: v("APP_URL") ?? "http://localhost:3100",
  appSecret: v("APP_SECRET") ?? "dev-only-secret-change-me-in-production",

  databaseUrl: v("DATABASE_URL"), // Supabase Postgres; unset = embedded PGlite in .data/pglite
  autoMigrate: (v("AUTO_MIGRATE") ?? "true") === "true",

  cloudinary: {
    accounts: [...cloudinaryAccount("1", "CLOUDINARY"), ...cloudinaryAccount("2", "CLOUDINARY_2")],
    active: v("CLOUDINARY_ACTIVE") ?? "1", // account that receives new uploads: 1 | 2
    folder: v("CLOUDINARY_FOLDER") ?? "potomac24-portal",
  },
  r2: {
    accountId: v("R2_ACCOUNT_ID"),
    accessKeyId: v("R2_ACCESS_KEY_ID"),
    secretAccessKey: v("R2_SECRET_ACCESS_KEY"),
    bucket: v("R2_BUCKET"),
    publicBucket: v("R2_PUBLIC_BUCKET"), // separate public bucket; files are copied here only when published
    publicBaseUrl: v("R2_PUBLIC_BASE_URL"), // public domain of that bucket, e.g. https://media.potomac24.com
  },
  storageRouting: {
    image: v("STORAGE_IMAGE_PROVIDER"),
    video: v("STORAGE_VIDEO_PROVIDER"),
    document: v("STORAGE_DOCUMENT_PROVIDER"),
  },

  wordpress: {
    url: v("WP_URL"),
    user: v("WP_USER"),
    appPassword: v("WP_APP_PASSWORD"),
    postStatus: v("WP_POST_STATUS") ?? "draft",
  },

  email: {
    resendApiKey: v("RESEND_API_KEY"),
    from: v("EMAIL_FROM") ?? "Potomac24 Portal <portal@potomac24.com>",
    editorialInbox: v("EDITORIAL_EMAIL") ?? "editor@potomac24.com",
  },

  turnstile: {
    siteKey: v("NEXT_PUBLIC_TURNSTILE_SITE_KEY"),
    secretKey: v("TURNSTILE_SECRET_KEY"),
  },

  guestSubmissionsPerHourPerIp: Number(v("GUEST_SUBMISSIONS_PER_HOUR_PER_IP") ?? 5),
};

export const integrations = {
  cloudinary: () => env.cloudinary.accounts.length > 0,
  r2: () => !!(env.r2.accountId && env.r2.accessKeyId && env.r2.secretAccessKey && env.r2.bucket),
  r2Public: () => !!(integrations.r2() && env.r2.publicBucket && env.r2.publicBaseUrl && env.r2.publicBucket !== env.r2.bucket),
  wordpress: () => !!(env.wordpress.url && env.wordpress.user && env.wordpress.appPassword),
  email: () => !!env.email.resendApiKey,
  turnstile: () => !!(env.turnstile.siteKey && env.turnstile.secretKey),
  supabase: () => !!env.databaseUrl,
};
