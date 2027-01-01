import Link from "next/link";
import { ChevronLeft, ChevronRight, Pencil, Plus, Receipt } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatYen, formatMonth, monthOptions } from "@/lib/types";
import { todayInJapan } from "@/lib/project-views";
import { deleteExpense } from "./actions";
import { DeleteButton } from "../delete-button";
import { FilterForm } from "../filter-form";
import { IconLink } from "../icon-link";
import { CategoryIcon } from "../category-icon";
import { CategoryBars, DescriptionList } from "../expense-breakdown";
import {
  UNCATEGORIZED,
  categoryOf,
  totalByCategory,
  totalByDescription,
} from "@/lib/expense-categories";
import { Avatar, Badge, EmptyState, PageHeader, cardClass, primaryButtonClass } from "../ui";

type ExpenseRow = {
  id: string;
  incurred_on: string;
  description: string;
  amount: number;
  is_fixed: boolean;
  is_billable: boolean;
  project: { code: string; name: string | null } | null;
  category: { id: string; name: string } | null;
  paid_by: { name: string } | null;
};

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function formatDay(date: string) {
  const [, m, d] = date.split("-").map(Number);
  return `${m}月${d}日（${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;
}

/** month は "2026-12"、期間の "2026-02..2027-01"、全期間の "all" のどれか。それ以外は今月にする */
function parsePeriod(value: string | undefined, thisMonth: string) {
  if (value === "all") return { month: value, from: null, to: null };
  const valid = /^\d{4}-(0[1-9]|1[0-2])(\.\.\d{4}-(0[1-9]|1[0-2]))?$/.test(value ?? "");
  const month = valid ? value! : thisMonth;
  const [from, to = from] = month.split("..");
  return { month, from, to };
}

function sum(rows: ExpenseRow[]) {
  return rows.reduce((s, e) => s + Number(e.amount), 0);
}

function groupBy(rows: ExpenseRow[], keyOf: (row: ExpenseRow) => string) {
  const groups = new Map<string, ExpenseRow[]>();
  for (const row of rows) {
    const key = keyOf(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return groups;
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; type?: string; category?: string }>;
}) {
  const params = await searchParams;
  const { type, category } = params;
  const thisMonth = todayInJapan().slice(0, 7);
  const { month, from, to } = parsePeriod(params.month, thisMonth);
  const isAll = month === "all";
  const isSingle = from !== null && from === to;
  const periodLabel = isAll
    ? "全期間"
    : isSingle
      ? formatMonth(month)
      : `${formatMonth(from)} 〜 ${formatMonth(to)}`;

  const supabase = await createClient();
  let query = supabase
    .from("expenses")
    .select(
      "*, project:projects(code, name), category:expense_categories(id, name), paid_by:members(name)",
    )
    .order("incurred_on", { ascending: false });
  if (from && to) {
    query = query.gte("incurred_on", `${from}-01`).lt("incurred_on", nextMonth(to));
  }
  if (type === "fixed") {
    query = query.eq("is_fixed", true);
  } else if (type === "variable") {
    query = query.eq("is_fixed", false);
  }

  const [{ data }, { data: monthRows }, { data: categoryRows }] = await Promise.all([
    query,
    supabase.from("monthly_summary").select("month").or("cost.gt.0,billable_cost.gt.0"),
    supabase.from("expense_categories").select("id, name").order("sort_order"),
  ]);
  const allCategories = (data ?? []) as ExpenseRow[];
  // 項目で絞り込んでも、ほかの項目と比べられるように内訳はすべて出す
  const categories = totalByCategory(allCategories);
  const expenses = category
    ? allCategories.filter((e) => categoryOf(e).id === category)
    : allCategories;
  const categoryOptions = [...(categoryRows ?? []), UNCATEGORIZED].map((c) => ({
    value: c.id as string,
    label: c.name as string,
  }));
  const categoryName = categoryOptions.find((c) => c.value === category)?.label;
  const total = sum(expenses);
  const billableTotal = sum(expenses.filter((e) => e.is_billable));
  const fixedTotal = sum(expenses.filter((e) => e.is_fixed));

  const months = monthOptions([
    ...(monthRows ?? []).map((m) => m.month as string),
    `${thisMonth}-01`,
    ...(isSingle ? [`${month}-01`] : []),
  ]);
  const index = months.findIndex((m) => m.value === month);
  const older = !isSingle ? undefined : months[index + 1]?.value;
  const newer = !isSingle ? undefined : months[index - 1]?.value;

  // 1か月なら日ごと、それより長ければ月ごとにまとめる
  const groups = [
    ...groupBy(expenses, (e) => (isSingle ? e.incurred_on : e.incurred_on.slice(0, 7))),
  ];

  function urlFor(target: string, targetCategory = category) {
    return `/expenses?month=${target}${type ? `&type=${type}` : ""}${
      targetCategory ? `&category=${encodeURIComponent(targetCategory)}` : ""
    }`;
  }

  return (
    <div>
      <PageHeader
        title="経費"
        action={
          <Link href="/expenses/new" className={primaryButtonClass}>
            <Plus size={16} />
            経費を追加
          </Link>
        }
      />

      <section
        aria-label="経費の合計"
        className={`${cardClass} mt-5 grid overflow-hidden lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr]`}
      >
        <div className="bg-brand-600 p-5 text-white sm:p-6">
          <div className="flex items-center justify-between">
            <MonthArrow href={older && urlFor(older)} label="前の月" icon={ChevronLeft} />
            <div className="text-center">
              <p className="font-bold">{periodLabel}</p>
              {categoryName && <p className="mt-0.5 text-sm text-brand-100">{categoryName}</p>}
            </div>
            <MonthArrow href={newer && urlFor(newer)} label="次の月" icon={ChevronRight} />
          </div>
          <p className="mt-5 text-center text-4xl font-bold tabular-nums">{formatYen(total)}</p>
          <p className="mt-1 text-center text-sm text-brand-100">{expenses.length}件</p>
          {billableTotal > 0 && (
            <p className="mt-1 text-center text-xs text-brand-100">
              うち実費請求 {formatYen(billableTotal)}（利益の計算には含めません）
            </p>
          )}
          {!type && (
            <dl className="mt-5 grid grid-cols-2 gap-3 text-center">
              {[
                ["固定費", fixedTotal],
                ["変動費", total - fixedTotal],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-white/10 py-2.5">
                  <dt className="text-xs text-brand-100">{label}</dt>
                  <dd className="font-bold tabular-nums">{formatYen(value as number)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className="p-5 sm:p-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">項目別</h2>
            {category && (
              <Link
                href={urlFor(month, "")}
                className="text-sm font-medium text-brand-600 hover:underline"
              >
                すべての項目に戻る
              </Link>
            )}
          </div>
          {categories.length === 0 && (
            <p className="mt-4 text-sm text-slate-500">この期間の経費はありません。</p>
          )}
          <div className="mt-2">
            <CategoryBars
              rows={categories}
              selected={category}
              hrefFor={(key) => urlFor(month, key === category ? "" : key)}
            />
          </div>
        </div>
        {expenses.length > 0 && (
          <div className="border-t border-slate-100 p-5 sm:p-6 lg:col-start-1 lg:row-start-2 lg:border-r lg:border-t-0">
            <h2 className="text-base font-bold text-slate-900">
              {categoryName ? `${categoryName}の内容別` : "金額の大きい内容"}
            </h2>
            <div className="mt-1">
              <DescriptionList rows={totalByDescription(expenses)} limit={category ? 10 : 5} />
            </div>
          </div>
        )}
      </section>

      <div className={`${cardClass} mt-5 p-4 sm:p-5`}>
        <FilterForm
          action="/expenses"
          clearHref={params.month || type || category ? "/expenses" : undefined}
          filters={[
            {
              name: "month",
              label: "期間",
              value: month,
              active: !!params.month && !isAll,
              options: [
                { value: "all", label: "全期間" },
                ...(isAll || isSingle ? [] : [{ value: month, label: periodLabel }]),
                ...months,
              ],
            },
            {
              name: "category",
              label: "項目",
              value: category ?? "",
              active: !!category,
              options: [{ value: "", label: "すべて" }, ...categoryOptions],
            },
            {
              name: "type",
              label: "種別",
              value: type ?? "",
              active: !!type,
              options: [
                { value: "", label: "すべて" },
                { value: "fixed", label: "固定費" },
                { value: "variable", label: "変動費" },
              ],
            },
          ]}
        />
      </div>

      {expenses.length === 0 && (
        <EmptyState icon={Receipt}>
          {category || type
            ? "条件に合う経費はありません。"
            : isAll
              ? "経費がまだ登録されていません。"
              : "この期間の経費はありません。"}{" "}
          {!isAll && (
            <Link href={urlFor("all")} className="font-medium text-brand-600 hover:underline">
              全期間を見る
            </Link>
          )}
        </EmptyState>
      )}

      {groups.map(([key, rows]) => (
        <section key={key} className="mt-5">
          <h2 className="flex items-baseline justify-between px-1 text-sm font-bold text-slate-700">
            {isSingle ? formatDay(key) : formatMonth(key)}
            <span className="font-medium tabular-nums text-slate-500">{formatYen(sum(rows))}</span>
          </h2>
          <ul className={`${cardClass} mt-2 divide-y divide-slate-100`}>
            {rows.map((e) => (
              <li
                key={e.id}
                className="flex items-center gap-3 px-4 py-3 first:rounded-t-2xl last:rounded-b-2xl hover:bg-brand-50/60"
              >
                <CategoryIcon name={e.category?.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link
                      href={`/expenses/${e.id}`}
                      className="text-sm font-bold text-slate-900 hover:text-brand-600"
                    >
                      {e.description}
                    </Link>
                    {e.is_fixed && <Badge tone="blue">固定費</Badge>}
                    {e.is_billable && <Badge tone="green">実費請求</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {!isSingle && `${formatDay(e.incurred_on)} ・ `}
                    {e.category?.name ?? "未分類"} ・ {projectLabel(e)}
                  </p>
                </div>
                {e.paid_by && (
                  <span className="hidden items-center gap-2 text-xs text-slate-600 sm:flex sm:w-28">
                    <Avatar name={e.paid_by.name} round />
                    {e.paid_by.name}
                  </span>
                )}
                <div className="flex flex-col items-end sm:flex-row sm:items-center sm:gap-2">
                  <span className="text-right text-base font-bold tabular-nums text-slate-900 sm:w-28">
                    {formatYen(e.amount)}
                  </span>
                  <span className="text-xs text-slate-500 sm:hidden">{e.paid_by?.name}</span>
                  <span className="flex">
                    <IconLink href={`/expenses/${e.id}`} label="編集" icon={Pencil} />
                    <DeleteButton
                      action={deleteExpense}
                      id={e.id}
                      confirmMessage={`「${e.description}」を本当に削除しますか？`}
                    />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MonthArrow({
  href,
  label,
  icon: Icon,
}: {
  href?: string;
  label: string;
  icon: typeof ChevronLeft;
}) {
  const className = "flex h-10 w-10 items-center justify-center rounded-full";
  if (!href) {
    return (
      <span className={`${className} text-white/30`}>
        <Icon size={20} />
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} className={`${className} bg-white/15 hover:bg-white/25`}>
      <Icon size={20} />
    </Link>
  );
}

function projectLabel(e: ExpenseRow) {
  if (!e.project) return "全社共通";
  return e.project.name ? `${e.project.code} ${e.project.name}` : e.project.code;
}
