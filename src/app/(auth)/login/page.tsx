import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/AuthForms";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(next ?? "/dashboard");
  return (
    <div className="card p-6 shadow-xl shadow-black/5 sm:p-8">
      <h1 className="mb-6 font-serif text-2xl font-bold">Sign in</h1>
      <LoginForm next={next} />
      <p className="mt-6 text-sm text-muted">
        New here? <Link href="/register" className="font-semibold text-navy underline-offset-2 hover:underline">Create a community account</Link>, or{" "}
        <Link href="/submit" className="font-semibold text-navy underline-offset-2 hover:underline">submit without an account</Link>.
      </p>
      <p className="mt-2 text-sm text-muted">Partner organizations join by invitation from the Potomac24 editorial team.</p>
    </div>
  );
}
