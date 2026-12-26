import Link from "next/link";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Track a submission" };

export default function TrackHelp() {
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader kicker="Guests" title="Track a submission" />
      <div className="card space-y-3 p-6 text-[15px] leading-relaxed text-muted">
        <p>When you submit without an account, we give you a <strong className="text-ink">private tracking link</strong> and email it to you. Open that link to see the status, read messages from editors and make requested changes.</p>
        <p>Lost the link? Email <a className="font-semibold text-navy hover:underline" href="mailto:editor@potomac24.com">editor@potomac24.com</a> with your tracking code (it starts with P24-).</p>
        <p>Submitting regularly? <Link className="font-semibold text-navy hover:underline" href="/register">Create a free account</Link> to see all your submissions in one place.</p>
      </div>
    </div>
  );
}
