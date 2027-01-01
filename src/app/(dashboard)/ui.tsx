import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { STATUS_COLORS, statusLabel, type ProjectStatus } from "@/lib/types";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 sm:text-sm";

export const primaryButtonClass =
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50";

export const secondaryButtonClass =
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";

export const cardClass = "rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5";

export const thClass = "whitespace-nowrap px-4 py-3";
export const theadRowClass =
  "border-b border-slate-200 text-left text-xs font-medium text-slate-500";

const TONES = {
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-rose-100 text-rose-800",
  blue: "bg-sky-100 text-sky-800",
  gray: "bg-slate-100 text-slate-600",
} as const;

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_COLORS[status].soft}`}
    >
      <span className={`h-2 w-2 rounded-full ${STATUS_COLORS[status].dot}`} />
      {statusLabel(status)}
    </span>
  );
}

const AVATAR_COLORS = [
  "bg-blue-600",
  "bg-orange-600",
  "bg-teal-600",
  "bg-pink-600",
  "bg-violet-600",
  "bg-green-700",
  "bg-amber-700",
  "bg-rose-600",
];

/** 名前の1文字目を入れた色つきの印。同じ名前はいつも同じ色になる */
export function Avatar({ name, round = false }: { name: string; round?: boolean }) {
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.codePointAt(0)!) % 9973;
  return (
    <span
      aria-hidden
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center text-sm font-bold text-white ${
        round ? "rounded-full" : "rounded-lg"
      } ${AVATAR_COLORS[hash % AVATAR_COLORS.length]}`}
    >
      {[...name][0]}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className={`${cardClass} mt-4 flex flex-col items-center gap-3 px-6 py-12 text-center`}>
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <Icon size={26} />
      </span>
      <p className="text-sm text-slate-600">{children}</p>
    </div>
  );
}

/** ラベルを押すと入力欄に移れるよう、入力欄を label で包む */
export function FormField({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-2 text-sm font-medium text-slate-700">
        {label}
        {required && (
          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-bold text-rose-700">
            必須
          </span>
        )}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function FormSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={`${cardClass} p-5 sm:p-6`}>
      <h2 className="mb-4 flex items-center gap-2.5 text-base font-bold text-slate-900">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Icon size={18} />
        </span>
        {title}
      </h2>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

/** 選択肢が少ない項目を、ボタンの並びで選ぶ。送信される値は select と同じ */
export function ChoiceField({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: readonly { value: string; label: string; mark?: ReactNode; hint?: string }[];
  defaultValue: string;
}) {
  // 説明つきの選択肢は長さがそろわないため、列をそろえて並べる
  const hasHints = options.some((o) => o.hint);
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className={hasHints ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-2"}>
        {options.map((o) => (
          <label
            key={o.value}
            className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:font-bold has-checked:text-brand-700 has-focus-visible:ring-2 has-focus-visible:ring-brand-200"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              defaultChecked={o.value === defaultValue}
              className="sr-only"
            />
            {o.mark}
            {o.hint ? (
              <span className="min-w-0 py-1.5">
                <span className="block">{o.label}</span>
                <span className="hidden text-xs font-normal text-slate-500 sm:block">{o.hint}</span>
              </span>
            ) : (
              o.label
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
