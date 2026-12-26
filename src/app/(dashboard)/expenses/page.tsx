import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatYen, formatMonth, monthOptions } from "@/lib/types";
import { deleteExpense } from "./actions";
import { DeleteButton } from "../delete-button";
import { FilterForm } from "../filter-form";
import { Badge, PageHeader, primaryButtonClass, thClass, theadRowClass } from "../ui";

type ExpenseRow = {
  id: string;
  incurred_on: string;
  description: string;
  amount: number;
  is_fixed: boolean;
  project: { code: string; name: string | null } | null;
  category: { name: string } | null;
  paid_by: { name: string } | null;
};

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12
    ? `${y + 1}-01-01`
    : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; type?: string }>;
}) {
  const { month, type } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("expenses")
    .select(
      "*, project:projects(code, name), category:expense_categories(name), paid_by:members(name)",
    )
    .order("incurred_on", { ascending: false });

  if (month) {
    query = query
      .gte("incurred_on", `${month}-01`)
      .lt("incurred_on", nextMonth(month));
  }

  if (type === "fixed") {
    query = query.eq("is_fixed", true);
  } else if (type === "variable") {
    query = query.eq("is_fixed", false);
  }

  const [{ data }, { data: months }] = await Promise.all([
    query,
    supabase.from("monthly_summary").select("month").gt("cost", 0),
  ]);
  const expenses = (data ?? []) as ExpenseRow[];
  const total = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const fixedTotal = expenses
    .filter((e) => e.is_fixed)
    .reduce((s, e) => s + Number(e.amount), 0);
  const hasFilter = !!(month || type);

  return (
    <div>
      <PageHeader
        title="経費一覧"
        action={
          <Link href="/expenses/new" className={primaryButtonClass}>
            ＋ 経費を追加
          </Link>
        }
      />

      <FilterForm
        action="/expenses"
        clearHref={hasFilter ? "/expenses" : undefined}
        filters={[
          {
            name: "month",
            label: "月",
            value: month ?? "",
            options: [
              { value: "", label: "すべて" },
              ...monthOptions((months ?? []).map((m) => m.month as string)),
            ],
          },
          {
            name: "type",
            label: "種別",
            value: type ?? "",
            options: [
              { value: "", label: "すべて" },
              { value: "fixed", label: "固定費" },
              { value: "variable", label: "変動費" },
            ],
          },
        ]}
      />

      <p className="mt-4 text-sm text-slate-600">
        {month ? `${formatMonth(month)} ` : ""}
        {expenses.length}件 ／ 合計{" "}
        <span className="font-semibold tabular-nums text-slate-900">{formatYen(total)}</span>
        {!type && (
          <span className="ml-1 tabular-nums">
            （固定費 {formatYen(fixedTotal)}・変動費 {formatYen(total - fixedTotal)}）
          </span>
        )}
      </p>

      {expenses.length === 0 ? (
        <p className="mt-8 text-center text-sm text-slate-500">
          {hasFilter ? "該当する経費がありません。" : "経費がまだ登録されていません。"}
        </p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm md:hidden">
            {expenses.map((e) => (
              <li key={e.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/expenses/${e.id}`} className="font-medium text-slate-900">
                    {e.description}
                  </Link>
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatYen(e.amount)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {e.incurred_on} ・ {projectLabel(e)} ・ {e.category?.name ?? "未分類"}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-slate-600">
                    <TypeBadge expense={e} />
                    {e.paid_by && `立替: ${e.paid_by.name}`}
                  </span>
                  <RowActions expense={e} />
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-2 hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
            <table className="min-w-full text-sm">
              <thead>
                <tr className={theadRowClass}>
                  <th className={thClass}>日付</th>
                  <th className={thClass}>内容</th>
                  <th className={`${thClass} text-right`}>金額</th>
                  <th className={thClass}>種別</th>
                  <th className={thClass}>案件</th>
                  <th className={thClass}>カテゴリ</th>
                  <th className={thClass}>立替者</th>
                  <th className={thClass}>操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-600">
                      {e.incurred_on}
                    </td>
                    <td className="min-w-40 px-3 py-2.5 font-medium text-slate-900">
                      {e.description}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-900">
                      {formatYen(e.amount)}
                    </td>
                    <td className="px-3 py-2.5">
                      <TypeBadge expense={e} />
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{projectLabel(e)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {e.category?.name ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {e.paid_by?.name ?? "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions expense={e} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function projectLabel(e: ExpenseRow) {
  if (!e.project) return "全社共通";
  return e.project.name ? `${e.project.code} ${e.project.name}` : e.project.code;
}

function TypeBadge({ expense }: { expense: ExpenseRow }) {
  return expense.is_fixed ? <Badge tone="blue">固定</Badge> : <Badge tone="gray">変動</Badge>;
}

function RowActions({ expense: e }: { expense: ExpenseRow }) {
  return (
    <div className="flex items-center gap-3 whitespace-nowrap text-sm">
      <Link href={`/expenses/${e.id}`} className="text-slate-700 hover:underline">
        編集
      </Link>
      <DeleteButton
        action={deleteExpense}
        id={e.id}
        confirmMessage={`「${e.description}」を本当に削除しますか？`}
      />
    </div>
  );
}
