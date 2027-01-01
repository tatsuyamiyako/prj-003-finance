import {
  BookOpen,
  Camera,
  Car,
  Coffee,
  Gift,
  GraduationCap,
  HandCoins,
  Home,
  KeyRound,
  Landmark,
  Megaphone,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingBasket,
  Shapes,
  Users,
  Video,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

const STYLES: Record<string, [icon: LucideIcon, color: string]> = {
  外注費: [Users, "bg-blue-100 text-blue-700"],
  広告宣伝費: [Megaphone, "bg-rose-100 text-rose-700"],
  旅費交通費: [Car, "bg-teal-100 text-teal-700"],
  通信費: [Wifi, "bg-sky-100 text-sky-700"],
  消耗品費: [ShoppingBasket, "bg-amber-100 text-amber-800"],
  賃借料: [KeyRound, "bg-violet-100 text-violet-700"],
  荷造運賃: [Package, "bg-orange-100 text-orange-700"],
  会議費: [Coffee, "bg-yellow-100 text-yellow-800"],
  接待交際費: [Gift, "bg-pink-100 text-pink-700"],
  支払手数料: [HandCoins, "bg-emerald-100 text-emerald-700"],
  保険料: [ShieldCheck, "bg-cyan-100 text-cyan-800"],
  新聞図書費: [BookOpen, "bg-indigo-100 text-indigo-700"],
  研修費: [GraduationCap, "bg-fuchsia-100 text-fuchsia-700"],
  修繕費: [Wrench, "bg-stone-200 text-stone-700"],
  地代家賃: [Home, "bg-lime-100 text-lime-800"],
  水道光熱費: [Zap, "bg-yellow-100 text-yellow-800"],
  租税公課: [Landmark, "bg-red-100 text-red-700"],
  雑費: [Shapes, "bg-slate-200 text-slate-700"],
  撮影関連: [Camera, "bg-orange-100 text-orange-700"],
  撮影機材: [Video, "bg-violet-100 text-violet-700"],
};

export function CategoryIcon({ name, small = false }: { name?: string; small?: boolean }) {
  const [Icon, color] = STYLES[name ?? ""] ?? [Receipt, "bg-slate-100 text-slate-600"];
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${color} ${
        small ? "h-7 w-7" : "h-10 w-10"
      }`}
    >
      <Icon size={small ? 15 : 19} />
    </span>
  );
}
