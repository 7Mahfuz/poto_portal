import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import type { DB } from "./index";
import {
  tiers,
  users,
  organizations,
  memberships,
  submissions,
  submissionLinks,
  comments,
  statusEvents,
  auditLog,
  type Limits,
} from "./schema";

export const DEMO_PASSWORD = "Demo!2026";

export const DEFAULT_TIERS: { id: string; name: string; description: string; sortOrder: number; limits: Limits }[] = [
  {
    id: "guest",
    name: "Guest",
    description: "Anyone, without an account. Small uploads only; large media goes through cloud links.",
    sortOrder: 0,
    limits: {
      maxFileMb: 10,
      maxFilesPerSubmission: 3,
      maxTotalMbPerSubmission: 20,
      submissionsPerMonth: 2,
      allowImages: true,
      allowVideos: false,
      allowDocuments: true,
      cloudLinksAllowed: true,
      maxCloudLinks: 2,
      priorityReview: false,
      maxRepresentatives: 0,
    },
  },
  {
    id: "community",
    name: "Community Contributor",
    description: "Registered community members. Standard submission facilities with limited direct uploads.",
    sortOrder: 1,
    limits: {
      maxFileMb: 15,
      maxFilesPerSubmission: 5,
      maxTotalMbPerSubmission: 50,
      submissionsPerMonth: 4,
      allowImages: true,
      allowVideos: false,
      allowDocuments: true,
      cloudLinksAllowed: true,
      maxCloudLinks: 3,
      priorityReview: false,
      maxRepresentatives: 0,
    },
  },
  {
    id: "partner",
    name: "Ecosystem Partner",
    description:
      "Verified institutions: state agencies, universities, incubators, accelerators and economic development organizations.",
    sortOrder: 2,
    limits: {
      maxFileMb: 100,
      maxFilesPerSubmission: 25,
      maxTotalMbPerSubmission: 500,
      submissionsPerMonth: 30,
      allowImages: true,
      allowVideos: true,
      allowDocuments: true,
      cloudLinksAllowed: true,
      maxCloudLinks: 10,
      priorityReview: true,
      maxRepresentatives: 10,
    },
  },
];

const days = (n: number) => new Date(Date.now() - n * 864e5);

export async function seedIfEmpty(db: DB) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(tiers);
  if (n > 0) return;
  await seed(db);
}

export async function seed(db: DB) {
  await db.insert(tiers).values(DEFAULT_TIERS.map((t) => ({ ...t, isSystem: true })));

  const hash = await bcrypt.hash(DEMO_PASSWORD, 11);
  const mk = (email: string, name: string, role: string, tierId = "community", jobTitle?: string) => ({
    email,
    name,
    role,
    tierId,
    jobTitle,
    passwordHash: hash,
  });

  const [admin, editor, dana, lee, sam, alex] = await db
    .insert(users)
    .values([
      mk("admin@potomac24.demo", "Portal Admin", "admin", "community", "Managing Editor"),
      mk("editor@potomac24.demo", "Jordan Reyes", "editor", "community", "Staff Editor"),
      mk("dana@chesapeaketech.demo", "Dana Whitfield", "contributor", "community", "Director of Communications"),
      mk("lee@chesapeaketech.demo", "Lee Park", "contributor", "community", "Communications Associate"),
      mk("sam@pvlab.demo", "Sam Okafor", "contributor", "community", "Program Manager"),
      mk("alex@example.com", "Alex Morgan", "contributor", "community", "Founder, Brightline Robotics"),
    ])
    .returning();

  const [ctdc, pvl] = await db
    .insert(organizations)
    .values([
      {
        name: "Chesapeake Technology Development Corp.",
        slug: "chesapeake-tech",
        type: "state_agency",
        website: "https://example.org/chesapeake-tech",
        description: "Fictional demo partner: a public technology-investment agency funding early-stage companies in the region.",
        contactEmail: "press@chesapeaketech.demo",
        emailDomain: "chesapeaketech.demo",
        tierId: "partner",
      },
      {
        name: "Potomac University Venture Lab",
        slug: "pu-venture-lab",
        type: "university",
        website: "https://example.org/pu-venture-lab",
        description: "Fictional demo partner: a university incubator. Has a custom override (250 MB files) set by the admin.",
        contactEmail: "news@pvlab.demo",
        emailDomain: "pvlab.demo",
        tierId: "partner",
        limitOverrides: { maxFileMb: 250, maxTotalMbPerSubmission: 2000 },
      },
    ])
    .returning();

  await db.insert(memberships).values([
    { organizationId: ctdc.id, userId: dana.id, role: "owner" },
    { organizationId: ctdc.id, userId: lee.id, role: "representative" },
    { organizationId: pvl.id, userId: sam.id, role: "owner" },
  ]);

  type Seed = {
    status: string;
    title: string;
    summary: string;
    body: string;
    category: string;
    by: "guest" | typeof alex | typeof dana;
    org?: typeof ctdc;
    submittedDaysAgo: number;
    links?: { url: string; provider: string; label: string; checkStatus: string }[];
  };

  const seeds: Seed[] = [
    {
      status: "submitted",
      title: "Chesapeake Tech invests $4.2M in 11 early-stage companies",
      summary: "The fourth-quarter round backs climate, life-science and cybersecurity startups across the region.",
      body: "BALTIMORE — Chesapeake Technology Development Corp. today announced $4.2 million in pre-seed and seed investments across 11 companies.\n\nThe round includes five climate-tech companies, four life-science startups and two cybersecurity firms. Seven of the founders are first-time entrepreneurs.\n\n\"This class shows how deep the regional pipeline has become,\" said the corporation's chief investment officer.",
      category: "Funding & Investment",
      by: dana,
      org: ctdc,
      submittedDaysAgo: 0.2,
      links: [{ url: "https://drive.google.com/drive/folders/demo-press-kit", provider: "google_drive", label: "Founder headshots and B-roll (2.1 GB)", checkStatus: "reachable" }],
    },
    {
      status: "in_review",
      title: "Venture Lab opens applications for its spring cohort",
      summary: "Twelve student and faculty teams will receive $25,000 grants, mentoring and lab space.",
      body: "COLLEGE PARK — Potomac University Venture Lab is accepting applications for its spring cohort until February 15.\n\nSelected teams receive non-dilutive $25,000 grants, weekly mentoring and access to prototyping labs.",
      category: "Education & Workforce",
      by: sam as typeof dana,
      org: pvl,
      submittedDaysAgo: 1.5,
    },
    {
      status: "submitted",
      title: "Brightline Robotics wins regional pitch competition",
      summary: "The warehouse-automation startup took first place and a $50,000 prize.",
      body: "Brightline Robotics, a two-year-old startup building warehouse picking robots, won first place at the regional pitch night last Thursday.\n\nThe company plans to use the prize to hire two engineers.",
      category: "Awards & Recognition",
      by: alex,
      submittedDaysAgo: 2,
    },
    {
      status: "submitted",
      title: "Community makerspace hosts free hardware workshop series",
      summary: "Six Saturday workshops on soldering, 3D printing and microcontrollers.",
      body: "A volunteer-run makerspace in Silver Spring will host six free Saturday workshops starting January 10.\n\nNo experience is required and materials are provided.",
      category: "Events",
      by: "guest",
      submittedDaysAgo: 3,
      links: [{ url: "https://www.dropbox.com/scl/fo/demo-workshop-photos", provider: "dropbox", label: "Workshop photos", checkStatus: "requires_sign_in" }],
    },
    {
      status: "changes_requested",
      title: "Chesapeake Tech names new board chair",
      summary: "A veteran life-science executive will lead the board starting in January.",
      body: "Chesapeake Technology Development Corp. today named a new chair of its board of directors.",
      category: "Economic Development",
      by: lee as typeof dana,
      org: ctdc,
      submittedDaysAgo: 5,
    },
    {
      status: "published",
      title: "Regional accelerator graduates its largest cohort",
      summary: "Eighteen companies presented at demo day to more than 200 investors.",
      body: "Eighteen companies graduated from the accelerator's fall program on Tuesday.",
      category: "Startups & Entrepreneurship",
      by: dana,
      org: ctdc,
      submittedDaysAgo: 9,
    },
    {
      status: "rejected",
      title: "Buy our new SaaS product today — 50% off!",
      summary: "Limited-time discount.",
      body: "Our product is the best. Sign up now.",
      category: "Other",
      by: "guest",
      submittedDaysAgo: 6,
    },
  ];

  let i = 0;
  for (const s of seeds) {
    i++;
    const isGuest = s.by === "guest";
    const u = s.by === "guest" ? null : s.by;
    const when = days(s.submittedDaysAgo);
    const code = `P24-DEMO${String(i).padStart(2, "0")}`;
    const [sub] = await db
      .insert(submissions)
      .values({
        code,
        status: s.status,
        title: s.title,
        summary: s.summary,
        body: s.body,
        category: s.category,
        contactName: u?.name ?? "Riley Chen",
        contactEmail: u?.email ?? "riley.chen@example.com",
        contactOrganization: isGuest ? "Silver Spring Makers (volunteer group)" : s.org ? null : "Brightline Robotics",
        submitterType: isGuest ? "guest" : s.org ? "partner" : "community",
        submitterUserId: u?.id ?? null,
        organizationId: s.org?.id ?? null,
        tierId: isGuest ? "guest" : s.org ? "partner" : "community",
        priority: s.org ? 10 : 0,
        submittedAt: when,
        createdAt: when,
        updatedAt: when,
        decidedAt: ["published", "rejected", "approved"].includes(s.status) ? days(s.submittedDaysAgo - 1) : null,
        publishedAt: s.status === "published" ? days(s.submittedDaysAgo - 1) : null,
        wpPostId: s.status === "published" ? 48211 : null,
        wpSimulated: s.status === "published",
        assignedEditorId: s.status === "in_review" ? editor.id : null,
      })
      .returning();

    const actor = u ? `${u.name} <${u.email}>` : "Riley Chen <riley.chen@example.com> (guest)";
    const ev = [{ submissionId: sub.id, fromStatus: "draft", toStatus: "submitted", actorUserId: u?.id ?? null, actorLabel: actor, createdAt: when }];
    const ed = `${editor.name} <${editor.email}>`;
    if (s.status === "in_review")
      ev.push({ submissionId: sub.id, fromStatus: "submitted", toStatus: "in_review", actorUserId: editor.id, actorLabel: ed, createdAt: days(1) });
    if (s.status === "changes_requested")
      ev.push({ submissionId: sub.id, fromStatus: "submitted", toStatus: "changes_requested", actorUserId: editor.id, actorLabel: ed, createdAt: days(4) });
    if (s.status === "published") {
      ev.push({ submissionId: sub.id, fromStatus: "submitted", toStatus: "approved", actorUserId: editor.id, actorLabel: ed, createdAt: days(8.5) });
      ev.push({ submissionId: sub.id, fromStatus: "approved", toStatus: "published", actorUserId: admin.id, actorLabel: `${admin.name} <${admin.email}>`, createdAt: days(8) });
    }
    if (s.status === "rejected")
      ev.push({ submissionId: sub.id, fromStatus: "submitted", toStatus: "rejected", actorUserId: editor.id, actorLabel: ed, createdAt: days(5) });
    await db.insert(statusEvents).values(ev);

    if (s.links) await db.insert(submissionLinks).values(s.links.map((l) => ({ ...l, submissionId: sub.id, checkedAt: when })));

    if (s.status === "changes_requested") {
      await db.insert(comments).values([
        {
          submissionId: sub.id,
          authorUserId: editor.id,
          authorLabel: editor.name,
          fromStaff: true,
          visibility: "submitter",
          body: "Thanks! Could you add the new chair's name, a short bio paragraph and a headshot (at least 1200 px wide)?",
          createdAt: days(4),
        },
        {
          submissionId: sub.id,
          authorUserId: editor.id,
          authorLabel: editor.name,
          fromStaff: true,
          visibility: "internal",
          body: "Hold until the governor's office confirms the appointment date.",
          createdAt: days(4),
        },
      ]);
    }
    if (s.status === "rejected") {
      await db.insert(comments).values({
        submissionId: sub.id,
        authorUserId: editor.id,
        authorLabel: editor.name,
        fromStaff: true,
        visibility: "submitter",
        body: "We only publish news about the regional business and innovation community, not product advertising. For paid placements, see potomac24.com/advertise.",
        createdAt: days(5),
      });
    }
  }

  await db.insert(auditLog).values({
    actorLabel: "System",
    action: "seed.demo_data",
    entityType: "system",
    details: { note: "Demo tiers, organizations, users and submissions created." },
  });
}
