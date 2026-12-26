import Link from "next/link";
import { ArrowRight, BadgeCheck, CloudUpload, FileText, Gauge, Link as LinkIcon, ShieldCheck, Users } from "lucide-react";
import { getDb } from "@/db";
import { tiers } from "@/db/schema";
import { asc } from "drizzle-orm";

export default async function Home() {
  const db = await getDb();
  const all = await db.select().from(tiers).orderBy(asc(tiers.sortOrder));
  const community = all.find((t) => t.id === "community")?.limits;
  const partner = all.find((t) => t.id === "partner")?.limits;

  return (
    <div>
      {/* Hero */}
      <section className="grid gap-10 pb-14 pt-4 md:grid-cols-[1.25fr_1fr] md:items-center">
        <div>
          <p className="kicker mb-4 flex items-center gap-2">
            <span className="inline-block h-4 w-1 bg-brand-red" aria-hidden /> Potomac24 Newsroom
          </p>
          <h1 className="font-serif text-4xl font-bold leading-[1.1] tracking-tight text-ink sm:text-5xl">
            Bring your news to the region&apos;s innovation community.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Submit press releases, photos and video to the Potomac24 editorial team. Every submission is screened, reviewed and edited before
            publication on potomac24.com and in the Potomac24 app.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/submit" className="btn-primary px-5 py-3 text-[15px]">
              Submit a press release <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link href="/login" className="btn-secondary px-5 py-3 text-[15px]">
              Partner sign in
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted">No account needed to submit. Create one to track status and keep drafts.</p>
        </div>
        <div className="card relative overflow-hidden p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-navy" aria-hidden />
          <p className="kicker mb-4">How it works</p>
          <ol className="space-y-5">
            {[
              ["Submit", "Your release, contact details, images, video and documents, or links to Google Drive, OneDrive or Dropbox."],
              ["Editorial screening", "An editor checks it against our editorial standards. Partner submissions are reviewed first."],
              ["Review", "We may ask you for changes. You reply and resubmit from your status page."],
              ["Publication", "Approved stories are edited and published on potomac24.com and in the app."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-4">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{i + 1}</span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-sm leading-relaxed text-muted">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Two access levels */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="card p-7">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-navy-50 text-navy"><Users className="size-5" aria-hidden /></span>
            <div>
              <p className="kicker">Open to everyone</p>
              <h2 className="font-serif text-xl font-bold">Community Contributors</h2>
            </div>
          </div>
          <p className="mb-5 text-[15px] leading-relaxed text-muted">
            Founders, small businesses, nonprofits and community groups. Submit as a guest, or create a free account to track your submissions.
          </p>
          <ul className="space-y-2.5 text-sm">
            <Feature icon={<FileText className="size-4" />}>Standard press release submission</Feature>
            <Feature icon={<CloudUpload className="size-4" />}>
              Direct uploads up to {community?.maxFileMb ?? 15} MB per file, {community?.maxFilesPerSubmission ?? 5} files
            </Feature>
            <Feature icon={<LinkIcon className="size-4" />}>Larger media through Google Drive, OneDrive or Dropbox links</Feature>
            <Feature icon={<Gauge className="size-4" />}>Status tracking with a private link or your account</Feature>
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/submit" className="btn-primary">Submit as a guest</Link>
            <Link href="/register" className="btn-secondary">Create account</Link>
          </div>
        </div>

        <div className="card relative overflow-hidden border-navy/20 bg-navy-deep p-7 text-white">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-white/10"><BadgeCheck className="size-5" aria-hidden /></span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">By invitation</p>
              <h2 className="font-serif text-xl font-bold">Ecosystem Partners</h2>
            </div>
          </div>
          <p className="mb-5 text-[15px] leading-relaxed text-white/75">
            Verified institutions: state agencies, universities, incubators, accelerators and economic development organizations.
          </p>
          <ul className="space-y-2.5 text-sm text-white/90">
            <Feature dark icon={<ShieldCheck className="size-4" />}>Organization profile with multiple authorized representatives</Feature>
            <Feature dark icon={<CloudUpload className="size-4" />}>
              Higher limits: up to {partner?.maxFileMb ?? 100} MB per file, video uploads, {partner?.submissionsPerMonth ?? 30} releases a month
            </Feature>
            <Feature dark icon={<Gauge className="size-4" />}>Submission dashboard and status tracking for the whole team</Feature>
            <Feature dark icon={<ArrowRight className="size-4" />}>Priority editorial review</Feature>
          </ul>
          <div className="mt-6">
            <Link href="/login" className="btn bg-white text-navy-deep hover:bg-navy-50">Partner sign in</Link>
          </div>
          <p className="mt-4 text-xs text-white/50">To become a partner, contact editor@potomac24.com.</p>
        </div>
      </section>

      <p className="mt-10 rounded-lg border border-line bg-white px-5 py-4 text-sm text-muted">
        <strong className="text-ink">Editorial independence:</strong> all submissions, from guests and partners alike, go through the same
        screening, review and approval before anything is published. Submission does not guarantee publication.
      </p>
    </div>
  );
}

function Feature({ icon, children, dark }: { icon: React.ReactNode; children: React.ReactNode; dark?: boolean }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className={`mt-0.5 ${dark ? "text-white/60" : "text-navy"}`} aria-hidden>{icon}</span>
      <span>{children}</span>
    </li>
  );
}
