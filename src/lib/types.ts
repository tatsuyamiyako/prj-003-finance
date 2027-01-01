export const PROJECT_STATUSES = [
  { value: "lost", label: "失注" },
  { value: "won", label: "受注" },
  { value: "in_progress", label: "進行中" },
  { value: "delivered", label: "納品完了" },
  { value: "paid", label: "入金済み" },
] as const;

export const INVOICE_STATUSES = [
  { value: "not_sent", label: "未送付" },
  { value: "sent", label: "送付済" },
] as const;

export const PAYMENT_STATUSES = [
  { value: "unpaid", label: "未着金" },
  { value: "paid", label: "着金済" },
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["value"];
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]["value"];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]["value"];

export type Business = {
  id: string;
  name: string;
  sort_order: number;
};

/** 案件の入力画面で「新しい事業を追加」を選んだときに、事業の ID の代わりに送る値 */
export const NEW_BUSINESS = "new";

export type ExpenseCategory = {
  id: string;
  name: string;
  sort_order: number;
};

export type Member = {
  id: string;
  name: string;
  email: string | null;
  is_settlement_participant: boolean;
  is_active: boolean;
};

export type Project = {
  id: string;
  code: string;
  name: string | null;
  client_name: string;
  business_id: string | null;
  summary: string | null;
  revenue_excl_tax: number;
  revenue_incl_tax: number;
  final_revenue: number;
  revenue_month: string | null;
  payment_month: string | null;
  status: ProjectStatus;
  invoice_status: InvoiceStatus;
  payment_status: PaymentStatus;
  next_action: string | null;
  notes: string | null;
  split_member_ids: string[] | null;
  is_split_done: boolean;
  needs_review: boolean;
};

export type Expense = {
  id: string;
  incurred_on: string;
  project_id: string | null;
  category_id: string | null;
  description: string;
  amount: number;
  paid_by_member_id: string | null;
  split_member_ids: string[] | null;
  notes: string | null;
  needs_review: boolean;
  is_fixed: boolean;
  /** お客さんに実費で請求する（案件に紐付く経費だけ） */
  is_billable: boolean;
};

export type ProjectProfit = {
  project_id: string;
  code: string;
  project_name: string | null;
  client_name: string;
  business_name: string | null;
  status: ProjectStatus;
  revenue_month: string | null;
  revenue_excl_tax: number;
  cost: number;
  gross_profit: number;
  gross_margin: number | null;
};

export function statusLabel(value: ProjectStatus) {
  return PROJECT_STATUSES.find((s) => s.value === value)?.label ?? value;
}

/** ステータスの色。dot は印や帯、soft は薄い背景と文字の組み合わせ */
export const STATUS_COLORS: Record<ProjectStatus, { dot: string; soft: string }> = {
  won: { dot: "bg-sky-500", soft: "bg-sky-100 text-sky-800" },
  in_progress: { dot: "bg-amber-500", soft: "bg-amber-100 text-amber-900" },
  delivered: { dot: "bg-violet-500", soft: "bg-violet-100 text-violet-800" },
  paid: { dot: "bg-emerald-500", soft: "bg-emerald-100 text-emerald-800" },
  lost: { dot: "bg-slate-400", soft: "bg-slate-200 text-slate-700" },
};

export function formatYen(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  const yen = Math.round(value);
  return `${yen < 0 ? "-" : ""}¥${Math.abs(yen).toLocaleString("ja-JP")}`;
}

/** "2026-12-01" → "2026年12月" */
export function formatMonth(value: string | null | undefined) {
  if (!value) return "—";
  const [y, m] = value.split("-");
  return `${y}年${Number(m)}月`;
}

/** 日付の並びから、重複を除いた月の選択肢（新しい順）を作る */
export function monthOptions(dates: (string | null)[]) {
  return [...new Set(dates.filter((d) => d !== null).map((d) => d.slice(0, 7)))]
    .sort()
    .reverse()
    .map((m) => ({ value: m, label: formatMonth(m) }));
}

export function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export function clientLabel(name: string) {
  return name.endsWith("様") ? name : `${name}様`;
}
