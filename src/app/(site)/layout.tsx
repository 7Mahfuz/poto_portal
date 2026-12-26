import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-10">{children}</main>
      <SiteFooter />
    </>
  );
}
