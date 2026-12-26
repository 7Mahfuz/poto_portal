import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { PortalError } from "./submissions";
import { LimitError } from "./limits";

export function guestTokenFrom(req: Request) {
  return req.headers.get("x-guest-token") || null;
}

/** Wraps a route handler: known errors become JSON { error } with a status code. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof PortalError) return NextResponse.json({ error: err.message }, { status: err.status });
      if (err instanceof LimitError) return NextResponse.json({ error: err.message, limit: true }, { status: 400 });
      if (err instanceof ZodError) return NextResponse.json({ error: err.issues[0]?.message ?? "Invalid input" }, { status: 400 });
      console.error(err);
      return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}
