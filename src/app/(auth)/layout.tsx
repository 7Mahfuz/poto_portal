import { AuthScene } from "@/components/AuthScene";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="relative isolate flex flex-1 items-center">
        <AuthScene />
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-12 lg:grid-cols-[1fr_440px]">
          <div className="hidden self-start pt-6 lg:block">
            <p className="max-w-md font-serif text-5xl font-bold leading-[1.08] tracking-tight text-balance">Send your news to the Potomac24 newsroom.</p>
            <p className="mt-5 max-w-sm text-[17px] leading-relaxed text-muted">Submit a press release, talk with the editors and follow it through to publication.</p>
          </div>
          <div className="mx-auto w-full max-w-[440px]">{children}</div>
        </div>
      </main>
      <SiteFooter flush />
    </div>
  );
}
