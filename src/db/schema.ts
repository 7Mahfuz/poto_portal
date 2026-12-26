import {
  pgTable,
  text,
  uuid,
  timestamp,
  integer,
  boolean,
  jsonb,
  bigint,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Limits and privileges. A tier holds a full set; organizations and users hold
 * partial overrides. Effective limits = tier → organization override → user override
 * (see src/lib/limits.ts).
 */
export type Limits = {
  maxFileMb: number;
  maxFilesPerSubmission: number;
  maxTotalMbPerSubmission: number;
  submissionsPerMonth: number;
  allowImages: boolean;
  allowVideos: boolean;
  allowDocuments: boolean;
  cloudLinksAllowed: boolean;
  maxCloudLinks: number;
  priorityReview: boolean;
  maxRepresentatives: number;
};
export type LimitOverrides = Partial<Limits>;

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const tiers = pgTable("tiers", {
  id: text("id").primaryKey(), // slug: guest | community | partner | …
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  limits: jsonb("limits").$type<Limits>().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isSystem: boolean("is_system").notNull().default(false),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    type: text("type").notNull().default("other"),
    website: text("website"),
    description: text("description").notNull().default(""),
    logoUrl: text("logo_url"),
    contactEmail: text("contact_email"),
    emailDomain: text("email_domain"), // if set, representatives' emails must use this domain
    tierId: text("tier_id").notNull().references(() => tiers.id),
    limitOverrides: jsonb("limit_overrides").$type<LimitOverrides>().notNull().default({}),
    verified: boolean("verified").notNull().default(true),
    status: text("status").notNull().default("active"), // active | suspended
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("organizations_slug_idx").on(t.slug)],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    jobTitle: text("job_title"),
    phone: text("phone"),
    passwordHash: text("password_hash"),
    role: text("role").notNull().default("contributor"), // admin | editor | contributor
    tierId: text("tier_id").notNull().default("community").references(() => tiers.id),
    limitOverrides: jsonb("limit_overrides").$type<LimitOverrides>().notNull().default({}),
    status: text("status").notNull().default("active"), // active | suspended
    createdAt: ts("created_at").notNull().defaultNow(),
    lastLoginAt: ts("last_login_at"),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const memberships = pgTable(
  "memberships",
  {
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("representative"), // owner | admin | representative
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.userId] })],
);

export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").notNull().default("representative"),
  tokenHash: text("token_hash").notNull(),
  invitedByUserId: uuid("invited_by_user_id").references(() => users.id),
  expiresAt: ts("expires_at").notNull(),
  acceptedAt: ts("accepted_at"),
  revokedAt: ts("revoked_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(), // public tracking code, e.g. P24-7KX4Q2
    status: text("status").notNull().default("draft"),
    title: text("title").notNull().default(""),
    subtitle: text("subtitle"),
    category: text("category"),
    summary: text("summary").notNull().default(""),
    body: text("body").notNull().default(""),
    contactName: text("contact_name").notNull().default(""),
    contactEmail: text("contact_email").notNull().default(""),
    contactPhone: text("contact_phone"),
    contactOrganization: text("contact_organization"), // free text for guests/community
    embargoAt: ts("embargo_at"),
    submitterType: text("submitter_type").notNull(), // guest | community | partner
    submitterUserId: uuid("submitter_user_id").references(() => users.id),
    organizationId: uuid("organization_id").references(() => organizations.id),
    tierId: text("tier_id").notNull(),
    priority: integer("priority").notNull().default(0),
    guestTokenHash: text("guest_token_hash"),
    ipHash: text("ip_hash"),
    assignedEditorId: uuid("assigned_editor_id").references(() => users.id),
    wpPostId: integer("wp_post_id"),
    wpEditUrl: text("wp_edit_url"),
    wpSimulated: boolean("wp_simulated").notNull().default(false),
    submittedAt: ts("submitted_at"),
    decidedAt: ts("decided_at"),
    publishedAt: ts("published_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("submissions_code_idx").on(t.code),
    index("submissions_status_idx").on(t.status, t.priority),
    index("submissions_user_idx").on(t.submitterUserId),
    index("submissions_org_idx").on(t.organizationId),
  ],
);

export const submissionFiles = pgTable(
  "submission_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // image | video | document
    provider: text("provider").notNull(), // cloudinary | r2 | local
    storageKey: text("storage_key").notNull(), // R2/local object key or Cloudinary public_id
    deliveryUrl: text("delivery_url"), // Cloudinary secure_url
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    status: text("status").notNull().default("pending"), // pending | uploaded
    caption: text("caption"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("submission_files_sub_idx").on(t.submissionId)],
);

export const submissionLinks = pgTable("submission_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  provider: text("provider").notNull(), // google_drive | onedrive | dropbox
  label: text("label"),
  checkStatus: text("check_status").notNull().default("unchecked"), // unchecked | reachable | requires_sign_in | unreachable
  checkedAt: ts("checked_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "cascade" }),
  authorUserId: uuid("author_user_id").references(() => users.id),
  authorLabel: text("author_label").notNull(),
  fromStaff: boolean("from_staff").notNull().default(false),
  visibility: text("visibility").notNull().default("submitter"), // internal | submitter
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const statusEvents = pgTable("status_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "cascade" }),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  actorUserId: uuid("actor_user_id").references(() => users.id),
  actorLabel: text("actor_label").notNull(),
  note: text("note"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    actorLabel: text("actor_label").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  submissionId: uuid("submission_id").references(() => submissions.id, { onDelete: "set null" }),
  status: text("status").notNull().default("logged"), // logged | sent | failed
  error: text("error"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export type Tier = typeof tiers.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Invitation = typeof invitations.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
export type SubmissionFile = typeof submissionFiles.$inferSelect;
export type SubmissionLink = typeof submissionLinks.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type StatusEvent = typeof statusEvents.$inferSelect;
