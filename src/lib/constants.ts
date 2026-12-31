/** The main WordPress site the portal belongs to. */
export const MAIN_SITE_URL = "https://potomac24.com";

export const SUBMISSION_STATUSES = [
  "draft",
  "submitted",
  "in_review",
  "changes_requested",
  "approved",
  "published",
  "rejected",
  "withdrawn",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  in_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
  published: "Published",
  rejected: "Not accepted",
  withdrawn: "Withdrawn",
};

/** Short explanations shown when hovering a status badge. */
export const STATUS_TIP: Record<SubmissionStatus, string> = {
  draft: "Not sent to the editors yet",
  submitted: "Sent, waiting for an editor to pick it up",
  in_review: "An editor is reading it now",
  changes_requested: "The editors asked for edits before it can go ahead",
  approved: "Accepted, waiting to be published",
  published: "Live, or sent to potomac24.com for publishing",
  rejected: "The editors decided not to publish it",
  withdrawn: "Taken back by the submitter",
};

export const TYPE_TIP: Record<string, string> = {
  partner: "Sent on behalf of a verified partner organization",
  community: "Sent from a free community account",
  guest: "Sent without an account",
};

export const CATEGORIES = [
  "Funding & Investment",
  "Startups & Entrepreneurship",
  "Economic Development",
  "Research & Innovation",
  "Education & Workforce",
  "Partnerships",
  "Awards & Recognition",
  "Events",
  "Policy & Government",
  "Other",
];

export const ORG_TYPES: Record<string, string> = {
  state_agency: "State / public agency",
  university: "University / college",
  incubator: "Incubator",
  accelerator: "Accelerator",
  edo: "Economic development organization",
  nonprofit: "Nonprofit",
  investor: "Investor / fund",
  company: "Company",
  other: "Other",
};

export const MEMBER_ROLES: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  representative: "Representative",
};

export const STAFF_ROLES = ["admin", "editor"] as const;

export const SUBMITTER_TYPE_LABEL: Record<string, string> = {
  guest: "Guest",
  community: "Community",
  partner: "Partner",
};
