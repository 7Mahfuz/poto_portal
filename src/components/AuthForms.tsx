"use client";

import { useActionState } from "react";
import { loginAction, registerAction, acceptInviteAction, type FormState } from "@/app/(site)/auth-actions";

function ErrorBox({ state }: { state: FormState }) {
  if (!state?.error) return null;
  return <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{state.error}</p>;
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <ErrorBox state={state} />
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(registerAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <ErrorBox state={state} />
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label className="label" htmlFor="name">Full name</label>
        <input className="input" id="name" name="name" autoComplete="name" required />
      </div>
      <div>
        <label className="label" htmlFor="jobTitle">Role or company <span className="font-normal text-muted">(optional)</span></label>
        <input className="input" id="jobTitle" name="jobTitle" placeholder="Founder, Brightline Robotics" />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
        <p className="hint">At least 10 characters.</p>
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
    </form>
  );
}

export function AcceptInviteForm({ token, email, needsPassword, defaultName }: { token: string; email: string; needsPassword: boolean; defaultName?: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <ErrorBox state={state} />
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="label">Email</label>
        <input className="input bg-slate-50" value={email} readOnly />
      </div>
      <div>
        <label className="label" htmlFor="name">Full name</label>
        <input className="input" id="name" name="name" defaultValue={defaultName} required />
      </div>
      <div>
        <label className="label" htmlFor="jobTitle">Job title <span className="font-normal text-muted">(optional)</span></label>
        <input className="input" id="jobTitle" name="jobTitle" placeholder="Director of Communications" />
      </div>
      {needsPassword && (
        <div>
          <label className="label" htmlFor="password">Choose a password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
          <p className="hint">At least 10 characters.</p>
        </div>
      )}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Joining…" : "Accept invitation"}</button>
    </form>
  );
}
