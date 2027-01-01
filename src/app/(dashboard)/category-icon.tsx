import { Camera, Car, Package, Receipt, Video, Wifi, type LucideIcon } from "lucide-react";

const STYLES: [keyword: string, icon: LucideIcon, soft: string, bar: string][] = [
  ["機材", Video, "bg-violet-100 text-violet-700", "bg-violet-500"],
  ["撮影", Camera, "bg-orange-100 text-orange-700", "bg-orange-500"],
  ["通信", Wifi, "bg-sky-100 text-sky-700", "bg-sky-500"],
  ["交通", Car, "bg-teal-100 text-teal-700", "bg-teal-500"],
  ["雑費", Package, "bg-pink-100 text-pink-700", "bg-pink-500"],
];

function styleOf(name: string | undefined) {
  const found = STYLES.find(([keyword]) => name?.includes(keyword));
  return found ?? (["", Receipt, "bg-slate-100 text-slate-600", "bg-slate-400"] as const);
}

export function CategoryIcon({ name, small = false }: { name?: string; small?: boolean }) {
  const [, Icon, soft] = styleOf(name);
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${soft} ${
        small ? "h-6 w-6" : "h-10 w-10"
      }`}
    >
      <Icon size={small ? 14 : 19} />
    </span>
  );
}

export function categoryBarClass(name?: string) {
  return styleOf(name)[3];
}
