import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/AuthForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8">
        <p className="kicker mb-2">Community Contributor</p>
        <h1 className="mb-2 font-serif text-2xl font-bold">Create your account</h1>
        <p className="mb-6 text-sm text-muted">Track your submissions, reply to editors and keep drafts. No account? You can still <Link className="font-semibold text-navy hover:underline" href="/submit">submit as a guest</Link>.</p>
        <RegisterForm next={next} />
        <p className="mt-6 text-sm text-muted">Already registered? <Link href="/login" className="font-semibold text-navy hover:underline">Sign in</Link></p>
      </div>
      <p className="mt-4 text-center text-xs text-muted">Representing an agency, university, incubator or accelerator? Ask editor@potomac24.com for a partner invitation.</p>
    </div>
  );
}
