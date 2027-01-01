import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export function IconLink({
  href,
  label,
  icon: Icon,
  newTab = false,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  newTab?: boolean;
}) {
  return (
    <Link
      href={href}
      target={newTab ? "_blank" : undefined}
      aria-label={label}
      title={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-brand-50 hover:text-brand-600"
    >
      <Icon size={17} />
    </Link>
  );
}
