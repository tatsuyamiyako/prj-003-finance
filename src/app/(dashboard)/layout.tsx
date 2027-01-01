import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { NavLinks } from "./nav-links";
import { SignOutButton } from "./sign-out-button";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-screen flex-col bg-canvas font-app text-slate-900 md:flex-row">
      <aside className="flex flex-col bg-brand-950 text-white md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0">
        <div className="flex items-center justify-between px-4 py-3 md:px-5 md:py-6">
          <span>
            <span className="block text-base font-bold tracking-wide">BRÜSCAPE</span>
            <span className="block text-xs text-brand-200">財務管理</span>
          </span>
          <div className="md:hidden">
            <SignOutButton />
          </div>
        </div>
        <NavLinks />
        <div className="hidden px-5 py-5 md:block">
          <p className="truncate text-xs text-brand-200">{user.email}</p>
          <SignOutButton />
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 pb-24 md:p-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
