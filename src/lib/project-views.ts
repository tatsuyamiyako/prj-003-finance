import type { Project } from "./types";

type ViewFields = Pick<
  Project,
  "status" | "invoice_status" | "payment_status" | "payment_month"
>;

/** 日本時間の今日（YYYY-MM-DD）。サーバの時計は UTC なので、そのまま使うと朝9時まで前日になる */
export function todayInJapan(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
}

function isUnpaid(p: ViewFields) {
  return p.payment_status !== "paid" && p.status !== "paid" && p.status !== "lost";
}

/** 入金予定の月を過ぎても着金していない */
export function isOverdue(p: ViewFields, today: string) {
  return isUnpaid(p) && !!p.payment_month && p.payment_month.slice(0, 7) < today.slice(0, 7);
}

export const PROJECT_VIEWS = [
  { value: "all", label: "すべて", match: () => true },
  {
    value: "active",
    label: "受注・進行中",
    match: (p) => p.status === "won" || p.status === "in_progress",
  },
  {
    value: "to_invoice",
    label: "請求書が未送付",
    match: (p) => p.status === "delivered" && p.invoice_status !== "sent",
  },
  {
    value: "awaiting",
    label: "入金待ち",
    match: (p) => isUnpaid(p) && p.invoice_status === "sent",
  },
  { value: "overdue", label: "入金の遅れ", match: isOverdue },
] as const satisfies readonly {
  value: string;
  label: string;
  match: (p: ViewFields, today: string) => boolean;
}[];
