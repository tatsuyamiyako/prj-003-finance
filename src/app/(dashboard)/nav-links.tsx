"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "ダッシュボード" },
  { href: "/projects", label: "案件管理" },
  { href: "/expenses", label: "経費入力" },
  { href: "/settlements", label: "立替精算" },
  { href: "/revenue-split", label: "個人別売上" },
] as const;

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="メインメニュー"
      className="flex overflow-x-auto px-2 pb-2 md:flex-1 md:gap-1 md:flex-col md:py-3"
    >
      {NAV.map((item) => {
        const current =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded-md px-2 py-2.5 text-xs md:px-3 md:py-2 md:text-sm ${
              current
                ? "bg-slate-900 font-medium text-white"
                : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
