import Link from "next/link";
import { AlertTriangle, ChevronRight, FileText, Hourglass, Plus, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatYen,
  formatMonth,
  monthOptions,
  type Project,
  type ProjectProfit,
} from "@/lib/types";
import { PROJECT_VIEWS, todayInJapan } from "@/lib/project-views";
import { summarizeBusinesses, summarizeClients } from "@/lib/analysis";
import { BusinessMix, ClientMix, MarginBar, ProjectMargins } from "./analysis";
import { ExpenseMix, FixedCosts } from "./expense-breakdown";
import { FilterForm } from "./filter-form";
import { MonthlyChart, type MonthlyPoint } from "./monthly-chart";
import {
  PageHeader,
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
  thClass,
  theadRowClass,
} from "./ui";

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12
    ? `${y + 1}-01-01`
    : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

const TODO_STYLES: Record<string, { icon: LucideIcon; note: string; color: string }> = {
  overdue: { icon: AlertTriangle, note: "入金月を過ぎて未着金", color: "bg-rose-600" },
  to_invoice: { icon: FileText, note: "納品済みで請求書が未送付", color: "bg-amber-600" },
  awaiting: { icon: Hourglass, note: "請求済みで入金を待っています", color: "bg-sky-600" },
};

/** month（YYYY-MM）から n か月ずらした月 */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
  }>;
}) {
  const { from, to } = await searchParams;
  const supabase = await createClient();

  const today = todayInJapan();
  const thisMonth = today.slice(0, 7);
  // 経費は先の月まで登録されているため、指定がなければ今月までの12か月を表示する
  const chartTo = from ? to || from : to || thisMonth;
  const chartFrom = from || shiftMonth(chartTo, -11);

  const [{ data: allProfits }, { data: allMonthly }, { data: allProjects }, { data: periodExpenses }] =
    await Promise.all([
      // 顧客の区分は全期間の受注回数で決めるため、期間で絞らずに読み込む
      supabase
        .from("project_profits")
        .select("*")
        .order("revenue_month", { ascending: false }),
      supabase.from("monthly_summary").select("*").order("month", { ascending: false }),
      supabase
        .from("projects")
        .select(
          "client_name, status, invoice_status, payment_status, payment_month, revenue_incl_tax",
        )
        .neq("status", "lost")
        .order("client_name"),
      supabase
        .from("expenses")
        .select(
          "amount, description, incurred_on, is_fixed, project_id, category:expense_categories(id, name)",
        )
        .eq("is_billable", false)
        .gte("incurred_on", `${chartFrom}-01`)
        .lt("incurred_on", nextMonth(chartTo)),
    ]);

  const projects = (allProjects ?? []) as Pick<
    Project,
    | "client_name"
    | "status"
    | "invoice_status"
    | "payment_status"
    | "payment_month"
    | "revenue_incl_tax"
  >[];
  const months = monthOptions((allMonthly ?? []).map((m) => m.month as string));

  const profits = (allProfits ?? []) as ProjectProfit[];
  const inPeriod = (p: ProjectProfit) => {
    const month = p.revenue_month?.slice(0, 7);
    return !!month && month >= chartFrom && month <= chartTo;
  };
  const periodProjects = profits.filter(inPeriod);
  const expenses = (periodExpenses ?? []) as unknown as {
    amount: number;
    description: string;
    incurred_on: string;
    is_fixed: boolean;
    project_id: string | null;
    category: { id: string; name: string } | null;
  }[];
  const unlinkedCost = expenses
    .filter((e) => e.project_id === null)
    .reduce((s, e) => s + Number(e.amount), 0);
  const undatedCount = profits.filter(
    (p) => !p.revenue_month && (Number(p.revenue_excl_tax) > 0 || Number(p.cost) > 0),
  ).length;

  const monthly = (allMonthly ?? []).filter((m) => {
    const month = (m.month as string).slice(0, 7);
    return month >= chartFrom && month <= chartTo;
  });
  const periodRevenue = monthly.reduce((s, m) => s + Number(m.revenue), 0);
  const periodCost = monthly.reduce((s, m) => s + Number(m.cost), 0);
  const points: MonthlyPoint[] = [];
  const firstMonth = monthly.at(-1)?.month.slice(0, 7) ?? chartTo;
  for (let m = firstMonth; m <= chartTo; m = shiftMonth(m, 1)) {
    const row = monthly.find((r) => r.month.startsWith(m));
    points.push({ month: `${m}-01`, revenue: Number(row?.revenue ?? 0), cost: Number(row?.cost ?? 0) });
  }

  const shownMonths = points.map((p) => p.month.slice(0, 7));
  const period = chartFrom === chartTo ? chartTo : `${chartFrom}..${chartTo}`;

  const hasFilter = !!(from || to);

  return (
    <div>
      <PageHeader
        title="ダッシュボード"
        action={
          <div className="flex gap-2">
            <Link href="/expenses/new" className={secondaryButtonClass}>
              <Plus size={16} />
              経費
            </Link>
            <Link href="/projects/new" className={primaryButtonClass}>
              <Plus size={16} />
              案件
            </Link>
          </div>
        }
      />

      <div className="mt-4">
        <FilterForm
          action="/"
          clearHref={hasFilter ? "/" : undefined}
          filters={[
            { name: "from", label: "開始月", value: from ?? "", active: !!from, options: [{ value: "", label: to ? "終了月までの12か月" : "直近12か月" }, ...months] },
            { name: "to", label: "終了月", value: to ?? "", active: !!to, options: [{ value: "", label: from ? "開始月と同じ" : "今月" }, ...months] },
          ]}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-label="売上と経費の推移" className={`${cardClass} overflow-hidden`}>
          <div className="bg-brand-600 px-5 py-5 text-white sm:px-6">
            <p className="text-sm text-brand-100">
              {formatMonth(points[0].month)}
              {points.length > 1 && ` 〜 ${formatMonth(points.at(-1)!.month)}`}
            </p>
            <div className="mt-2 flex flex-wrap items-end gap-x-8 gap-y-3">
              <div>
                <p className="text-xs text-brand-100">売上（税抜）</p>
                <p className="text-3xl font-bold tabular-nums sm:text-4xl">{formatYen(periodRevenue)}</p>
              </div>
              <div>
                <p className="text-xs text-brand-100">経費</p>
                <p className="text-xl font-bold tabular-nums">{formatYen(periodCost)}</p>
              </div>
              <div>
                <p className="text-xs text-brand-100">差引</p>
                <p className="text-xl font-bold tabular-nums">{formatYen(periodRevenue - periodCost)}</p>
              </div>
            </div>
          </div>
          <div className="p-5 sm:p-6">
            <MonthlyChart points={points} />
          </div>
        </section>

        <section aria-label="今やること" className={`${cardClass} p-5 sm:p-6`}>
          <h2 className="text-base font-bold text-slate-900">今やること</h2>
          <ul className="mt-3 space-y-3">
            {Object.entries(TODO_STYLES).map(([value, { icon: Icon, note, color }]) => {
              const view = PROJECT_VIEWS.find((v) => v.value === value)!;
              const items = projects.filter((p) => view.match(p, today));
              const amount = items.reduce((sum, p) => sum + Number(p.revenue_incl_tax), 0);
              return (
                <li key={value}>
                  <Link
                    href={`/projects?view=${value}`}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 hover:border-brand-200 hover:bg-brand-50"
                  >
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white ${
                        items.length > 0 ? color : "bg-slate-300"
                      }`}
                    >
                      <Icon size={21} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{view.label}</span>
                        <span className="text-xl font-bold tabular-nums text-slate-900">
                          {items.length}
                          <span className="ml-0.5 text-xs font-medium">件</span>
                        </span>
                      </span>
                      <span className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-600">
                        <span>{note}</span>
                        <span className="tabular-nums">{formatYen(amount)}</span>
                      </span>
                    </span>
                    <ChevronRight size={17} className="text-slate-400 group-hover:text-brand-600" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-slate-500">金額は税込です。</p>
        </section>
      </div>

      <ExpenseMix rows={expenses} months={shownMonths} period={period} />
      <FixedCosts
        rows={expenses.filter((e) => e.is_fixed)}
        months={shownMonths}
        period={period}
      />

      <ProjectMargins
        projects={periodProjects}
        unlinkedCost={unlinkedCost}
        undatedCount={undatedCount}
      />

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <ClientMix clients={summarizeClients(profits, inPeriod)} />
        <BusinessMix businesses={summarizeBusinesses(periodProjects)} />
      </div>

      <section aria-label="月次サマリー" className={`${cardClass} mt-5`}>
        <h2 className="p-5 pb-2 text-base font-bold text-slate-900 sm:px-6">月次サマリー</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className={theadRowClass}>
                <th className={thClass}>月</th>
                <th className={`${thClass} text-right`}>売上</th>
                <th className={`${thClass} text-right`}>経費</th>
                <th className={`${thClass} text-right`}>粗利</th>
                <th className={thClass}>粗利率</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthly.map((m) => (
                <tr key={m.month} className="hover:bg-brand-50/60">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                    {formatMonth(m.month)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900">
                    {formatYen(m.revenue)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">
                    {formatYen(m.cost)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums ${
                      m.gross_profit < 0 ? "text-rose-700" : "text-slate-900"
                    }`}
                  >
                    {formatYen(m.gross_profit)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <MarginBar margin={m.gross_margin} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
