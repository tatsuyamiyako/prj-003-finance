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
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex flex-col border-b border-slate-200 bg-slate-50 md:sticky md:top-0 md:h-screen md:w-52 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:border-b md:border-slate-200">
          <span className="text-sm font-semibold text-slate-900">財務管理</span>
          <div className="md:hidden">
            <SignOutButton />
          </div>
        </div>
        <NavLinks />
        <div className="hidden border-t border-slate-200 px-4 py-3 md:block">
          <p className="truncate text-xs text-slate-500">{user.email}</p>
          <SignOutButton />
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-white p-4 md:p-6">{children}</main>
    </div>
  );
}
