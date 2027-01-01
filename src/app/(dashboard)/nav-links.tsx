"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Briefcase, LayoutDashboard, PieChart, Receipt } from "lucide-react";

const NAV = [
  { href: "/", label: "ダッシュボード", short: "ホーム", icon: LayoutDashboard },
  { href: "/projects", label: "案件管理", short: "案件", icon: Briefcase },
  { href: "/expenses", label: "経費入力", short: "経費", icon: Receipt },
  { href: "/settlements", label: "立替精算", short: "精算", icon: ArrowLeftRight },
  { href: "/revenue-split", label: "個人別売上", short: "売上", icon: PieChart },
] as const;

/** パソコンでは左の縦メニュー、スマホでは画面下のタブ */
export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="メインメニュー"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:static md:flex md:flex-1 md:flex-col md:gap-1 md:border-0 md:bg-transparent md:px-3 md:py-2"
    >
      {NAV.map(({ href, label, short, icon: Icon }) => {
        const current = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={current ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-[11px] md:flex-row md:gap-3 md:rounded-lg md:px-3 md:text-sm ${
              current
                ? "font-bold text-brand-600 md:bg-brand-600 md:text-white"
                : "text-slate-500 md:text-brand-100 md:hover:bg-white/10"
            }`}
          >
            <Icon size={20} strokeWidth={current ? 2.4 : 2} />
            <span className="md:hidden">{short}</span>
            <span className="hidden md:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
