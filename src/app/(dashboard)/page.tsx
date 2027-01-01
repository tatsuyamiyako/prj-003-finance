import Link from "next/link";
import { AlertTriangle, ChevronRight, FileText, Hourglass, Plus, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatYen,
  formatPercent,
  clientLabel,
  formatMonth,
  monthOptions,
  PROJECT_STATUSES,
  type Project,
  type ProjectProfit,
  type ProjectStatus,
} from "@/lib/types";
import { PROJECT_VIEWS, todayInJapan } from "@/lib/project-views";
import { FilterForm } from "./filter-form";
import { MonthlyChart, type MonthlyPoint } from "./monthly-chart";
import {
  Avatar,
  PageHeader,
  StatusBadge,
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

const ALL = { value: "", label: "すべて" };

const ACTIVE_STATUSES: ProjectStatus[] = ["won", "in_progress", "delivered"];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    status?: string;
    client?: string;
  }>;
}) {
  const { from, to, status, client } = await searchParams;
  const supabase = await createClient();

  let profitsQuery = supabase
    .from("project_profits")
    .select("*")
    .order("revenue_month", { ascending: false });

  const today = todayInJapan();
  const thisMonth = today.slice(0, 7);
  // 経費は先の月まで登録されているため、指定がなければ今月までの12か月を表示する
  const chartTo = from ? to || from : to || thisMonth;
  const chartFrom = from || shiftMonth(chartTo, -11);

  if (from) {
    const end = to || from;
    profitsQuery = profitsQuery
      .gte("revenue_month", `${from}-01`)
      .lt("revenue_month", nextMonth(end));
  } else if (to) {
    profitsQuery = profitsQuery.lt("revenue_month", nextMonth(to));
  }

  if (status === "all") {
    // no status filter
  } else if (status && status !== "active") {
    profitsQuery = profitsQuery.eq("status", status);
  } else {
    profitsQuery = profitsQuery.in("status", ACTIVE_STATUSES);
  }

  if (client) {
    profitsQuery = profitsQuery.eq("client_name", client);
  }

  const [{ data: profits }, { data: allMonthly }, { data: allProjects }] =
    await Promise.all([
      profitsQuery,
      supabase.from("monthly_summary").select("*").order("month", { ascending: false }),
      supabase
        .from("projects")
        .select(
          "client_name, status, invoice_status, payment_status, payment_month, revenue_incl_tax",
        )
        .neq("status", "lost")
        .order("client_name"),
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
  const clients = [...new Set(projects.map((p) => p.client_name))];
  const months = monthOptions((allMonthly ?? []).map((m) => m.month as string));

  const totalRevenue = (profits ?? []).reduce(
    (s: number, p: ProjectProfit) => s + Number(p.revenue_excl_tax),
    0,
  );
  const totalCost = (profits ?? []).reduce(
    (s: number, p: ProjectProfit) => s + Number(p.cost),
    0,
  );
  const totalProfit = totalRevenue - totalCost;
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

  const totalMargin = totalRevenue > 0 ? totalProfit / totalRevenue : null;

  const hasFilter = !!(from || to || (status && status !== "active") || client);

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

      <section aria-label="案件ごとの利益" className={`${cardClass} mt-5`}>
        <div className="p-5 sm:p-6">
          <h2 className="mb-4 text-base font-bold text-slate-900">案件ごとの利益</h2>
          <FilterForm
            action="/"
            clearHref={hasFilter ? "/" : undefined}
            filters={[
              { name: "from", label: "開始月", value: from ?? "", active: !!from, options: [{ value: "", label: "指定なし" }, ...months] },
              { name: "to", label: "終了月", value: to ?? "", active: !!to, options: [{ value: "", label: from ? "開始月と同じ" : "指定なし" }, ...months] },
              {
                name: "status",
                label: "ステータス",
                value: status || "active",
                active: !!status && status !== "active",
                options: [
                  { value: "active", label: "入金前の案件" },
                  { value: "all", label: "すべて" },
                  // 失注は集計用ビューに含まれないため、選んでも必ず0件になる
                  ...PROJECT_STATUSES.filter((s) => s.value !== "lost"),
                ],
              },
              {
                name: "client",
                label: "クライアント",
                value: client ?? "",
                active: !!client,
                options: [ALL, ...clients.map((c) => ({ value: c, label: clientLabel(c) }))],
              },
            ]}
          />
          <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["売上（税抜）", formatYen(totalRevenue), "bg-sky-50"],
              ["原価", formatYen(totalCost), "bg-orange-50"],
              ["粗利", formatYen(totalProfit), "bg-emerald-50"],
              ["粗利率", formatPercent(totalMargin), "bg-violet-50"],
            ].map(([label, value, color]) => (
              <div key={label} className={`rounded-xl px-4 py-3 ${color}`}>
                <dt className="text-xs text-slate-600">{label}</dt>
                <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 sm:text-xl">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="overflow-x-auto border-t border-slate-100">
          <table className="min-w-full text-sm">
            <thead>
              <tr className={theadRowClass}>
                <th className={thClass}>案件</th>
                <th className={thClass}>ステータス</th>
                <th className={thClass}>売上月</th>
                <th className={`${thClass} text-right`}>売上（税抜）</th>
                <th className={`${thClass} text-right`}>原価</th>
                <th className={`${thClass} text-right`}>粗利</th>
                <th className={thClass}>粗利率</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(profits ?? []).map((p: ProjectProfit) => (
                <tr key={p.project_id} className="hover:bg-brand-50/60">
                  <td className="min-w-64 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={p.client_name} />
                      <div>
                        <Link
                          href={`/projects/${p.project_id}`}
                          className="font-bold text-slate-900 hover:text-brand-600"
                        >
                          {p.project_name || "（案件名なし）"}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {clientLabel(p.client_name)} ・ {p.code}
                          {p.business_name && ` ・ ${p.business_name}`}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatMonth(p.revenue_month)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-900">
                    {formatYen(p.revenue_excl_tax)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">
                    {formatYen(p.cost)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums ${
                      p.gross_profit < 0 ? "text-rose-700" : "text-slate-900"
                    }`}
                  >
                    {formatYen(p.gross_profit)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <MarginBar margin={p.gross_margin} />
                  </td>
                </tr>
              ))}
              {(profits ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    該当する案件がありません。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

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

function MarginBar({ margin }: { margin: number | null }) {
  if (margin === null) return <span className="text-slate-500">—</span>;
  const width = Math.min(100, Math.max(0, margin * 100));
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="h-2 w-16 overflow-hidden rounded-full bg-emerald-100">
        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${width}%` }} />
      </span>
      <span className="tabular-nums text-slate-700">{formatPercent(margin)}</span>
    </span>
  );
}
