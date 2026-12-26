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
