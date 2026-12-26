import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AuthForms";
import { getCurrentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { DEMO_PASSWORD } from "@/db/seed";

export const metadata = { title: "Sign in" };

const DEMO_ACCOUNTS = [
  ["admin@potomac24.demo", "Admin (all settings)"],
  ["editor@potomac24.demo", "Editor (review queue)"],
  ["dana@chesapeaketech.demo", "Partner owner · Chesapeake Tech"],
  ["lee@chesapeaketech.demo", "Partner representative"],
  ["sam@pvlab.demo", "Partner owner · Venture Lab"],
  ["alex@example.com", "Community contributor"],
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(next ?? "/dashboard");
  return (
    <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-[1fr_320px]">
      <div className="card p-8">
        <p className="kicker mb-2">Partner Portal</p>
        <h1 className="mb-6 font-serif text-2xl font-bold">Sign in</h1>
        <LoginForm next={next} />
        <p className="mt-6 text-sm text-muted">
          New here? <Link href="/register" className="font-semibold text-navy underline-offset-2 hover:underline">Create a community account</Link>, or{" "}
          <Link href="/submit" className="font-semibold text-navy underline-offset-2 hover:underline">submit without an account</Link>.
        </p>
        <p className="mt-2 text-sm text-muted">Partner organizations join by invitation from the Potomac24 editorial team.</p>
      </div>
      {env.demoMode && (
        <aside className="card self-start border-dashed bg-navy-50/50 p-5">
          <p className="kicker mb-3">Demo accounts</p>
          <p className="mb-3 text-xs text-muted">
            Password for all: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-ink">{DEMO_PASSWORD}</code>
          </p>
          <ul className="space-y-2.5 text-sm">
            {DEMO_ACCOUNTS.map(([email, label]) => (
              <li key={email}>
                <p className="font-mono text-xs text-ink">{email}</p>
                <p className="text-xs text-muted">{label}</p>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
