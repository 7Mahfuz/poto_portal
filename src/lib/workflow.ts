import type { SubmissionStatus } from "./constants";

/** Which status changes editors may make. Every path to "published" passes "approved". */
export const STAFF_TRANSITIONS: Record<SubmissionStatus, SubmissionStatus[]> = {
  draft: [],
  submitted: ["in_review", "changes_requested", "approved", "rejected"],
  in_review: ["changes_requested", "approved", "rejected"],
  changes_requested: ["in_review", "rejected"],
  approved: ["published", "in_review"],
  published: [],
  rejected: ["in_review"],
  withdrawn: [],
};

/** Statuses in which the submitter can still edit the content and files. */
export const SUBMITTER_EDITABLE: SubmissionStatus[] = ["draft", "changes_requested"];

/** Statuses from which the submitter may (re)submit. */
export const SUBMITTABLE: SubmissionStatus[] = ["draft", "changes_requested"];

/** Statuses from which the submitter may withdraw. */
export const WITHDRAWABLE: SubmissionStatus[] = ["draft", "submitted", "in_review", "changes_requested"];

export const ACTIVE_QUEUE: SubmissionStatus[] = ["submitted", "in_review", "changes_requested", "approved"];

export function canStaffMove(from: string, to: string) {
  return (STAFF_TRANSITIONS[from as SubmissionStatus] ?? []).includes(to as SubmissionStatus);
}
