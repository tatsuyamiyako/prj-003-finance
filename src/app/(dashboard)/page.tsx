import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  formatYen,
  formatPercent,
  clientLabel,
  statusLabel,
  statusBadgeClass,
  formatMonth,
  monthOptions,
  PROJECT_STATUSES,
  type Project,
  type ProjectProfit,
  type ProjectStatus,
} from "@/lib/types";
import { PROJECT_VIEWS, todayInJapan } from "@/lib/project-views";
import { FilterForm } from "./filter-form";
import { PageHeader, StatCard, thClass, theadRowClass } from "./ui";

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12
    ? `${y + 1}-01-01`
    : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

const TODO_VIEWS = PROJECT_VIEWS.filter((v) =>
  ["to_invoice", "awaiting", "overdue"].includes(v.value),
);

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

  let monthlyQuery = supabase
    .from("monthly_summary")
    .select("*")
    .order("month", { ascending: false });

  if (from) {
    const end = to || from;
    profitsQuery = profitsQuery
      .gte("revenue_month", `${from}-01`)
      .lt("revenue_month", nextMonth(end));
    monthlyQuery = monthlyQuery
      .gte("month", `${from}-01`)
      .lt("month", nextMonth(end));
  } else if (to) {
    profitsQuery = profitsQuery.lt("revenue_month", nextMonth(to));
    monthlyQuery = monthlyQuery.lt("month", nextMonth(to));
  } else {
    monthlyQuery = monthlyQuery.limit(12);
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

  const [{ data: profits }, { data: monthly }, { data: allProjects }, { data: allMonths }] =
    await Promise.all([
      profitsQuery,
      monthlyQuery,
      supabase
        .from("projects")
        .select(
          "client_name, status, invoice_status, payment_status, payment_month, revenue_incl_tax",
        )
        .neq("status", "lost")
        .order("client_name"),
      supabase.from("monthly_summary").select("month"),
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
  const months = monthOptions((allMonths ?? []).map((m) => m.month as string));
  const today = todayInJapan();

  const totalRevenue = (profits ?? []).reduce(
    (s: number, p: ProjectProfit) => s + Number(p.revenue_excl_tax),
    0,
  );
  const totalCost = (profits ?? []).reduce(
    (s: number, p: ProjectProfit) => s + Number(p.cost),
    0,
  );
  const totalProfit = totalRevenue - totalCost;
  const totalMargin = totalRevenue > 0 ? totalProfit / totalRevenue : null;

  const hasFilter = !!(from || to || (status && status !== "active") || client);

  return (
    <div>
      <PageHeader title="ダッシュボード" />

      <section aria-label="対応が必要な案件" className="mt-4 grid gap-3 sm:grid-cols-3">
        {TODO_VIEWS.map((v) => {
          const items = projects.filter((p) => v.match(p, today));
          const amount = items.reduce((sum, p) => sum + Number(p.revenue_incl_tax), 0);
          const urgent = v.value === "overdue" && items.length > 0;
          return (
            <Link
              key={v.value}
              href={`/projects?view=${v.value}`}
              className={`flex items-center justify-between rounded-lg border px-4 py-3 ${
                urgent
                  ? "border-red-200 bg-red-50 hover:bg-red-100"
                  : "border-slate-200 bg-slate-50 hover:bg-slate-100"
              }`}
            >
              <span>
                <span className={`block text-sm font-medium ${urgent ? "text-red-700" : "text-slate-900"}`}>
                  {v.label}
                </span>
                <span className="mt-0.5 block text-xs tabular-nums text-slate-600">
                  税込 {formatYen(amount)}
                </span>
              </span>
              <span className={`text-xl font-semibold tabular-nums ${urgent ? "text-red-700" : "text-slate-900"}`}>
                {items.length}
                <span className="ml-0.5 text-sm font-normal">件</span>
              </span>
            </Link>
          );
        })}
      </section>

      <h2 className="mt-8 text-base font-semibold text-slate-900">利益</h2>
      <FilterForm
        action="/"
        clearHref={hasFilter ? "/" : undefined}
        filters={[
          { name: "from", label: "開始月", value: from ?? "", options: [{ value: "", label: "指定なし" }, ...months] },
          { name: "to", label: "終了月", value: to ?? "", options: [{ value: "", label: from ? "開始月と同じ" : "指定なし" }, ...months] },
          {
            name: "status",
            label: "ステータス",
            value: status || "active",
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
            options: [ALL, ...clients.map((c) => ({ value: c, label: clientLabel(c) }))],
          },
        ]}
      />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="売上合計（税抜）" value={formatYen(totalRevenue)} />
        <StatCard label="原価合計" value={formatYen(totalCost)} />
        <StatCard label="粗利合計" value={formatYen(totalProfit)} />
        <StatCard label="粗利率" value={formatPercent(totalMargin)} />
      </div>

      <h2 className="mt-8 text-sm font-semibold text-slate-900">
        案件別利益
      </h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-sm">
          <thead>
            <tr className={theadRowClass}>
              <th className={thClass}>案件</th>
              <th className={thClass}>事業</th>
              <th className={thClass}>ステータス</th>
              <th className={thClass}>売上月</th>
              <th className={`${thClass} text-right`}>売上(税抜)</th>
              <th className={`${thClass} text-right`}>原価</th>
              <th className={`${thClass} text-right`}>粗利</th>
              <th className={`${thClass} text-right`}>粗利率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(profits ?? []).map((p: ProjectProfit) => (
              <tr key={p.project_id} className="hover:bg-slate-50">
                <td className="min-w-56 px-3 py-2">
                  <Link
                    href={`/projects/${p.project_id}`}
                    className="font-medium text-slate-900 hover:underline"
                  >
                    {p.project_name ?? "（案件名なし）"}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {p.code} ・ {clientLabel(p.client_name)}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                  {p.business_name ?? "—"}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(p.status)}`}
                  >
                    {statusLabel(p.status)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                  {formatMonth(p.revenue_month)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatYen(p.revenue_excl_tax)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatYen(p.cost)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatYen(p.gross_profit)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatPercent(p.gross_margin)}
                </td>
              </tr>
            ))}
            {(profits ?? []).length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-8 text-center text-slate-500"
                >
                  該当する案件がありません。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-sm font-semibold text-slate-900">
        月次サマリー
      </h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-sm">
          <thead>
            <tr className={theadRowClass}>
              <th className={thClass}>月</th>
              <th className={`${thClass} text-right`}>売上</th>
              <th className={`${thClass} text-right`}>原価</th>
              <th className={`${thClass} text-right`}>粗利</th>
              <th className={`${thClass} text-right`}>粗利率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(monthly ?? []).map((m: Record<string, unknown>) => (
              <tr key={m.month as string} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                  {formatMonth(m.month as string)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatYen(m.revenue as number)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatYen(m.cost as number)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatYen(m.gross_profit as number)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                  {formatPercent(m.gross_margin as number | null)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
