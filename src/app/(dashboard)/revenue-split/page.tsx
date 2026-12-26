import { createClient } from "@/lib/supabase/server";
import { formatYen, formatMonth, monthOptions, clientLabel } from "@/lib/types";
import { FilterForm } from "../filter-form";
import { PageHeader, StatCard, thClass, theadRowClass } from "../ui";

type Project = {
  id: string;
  code: string;
  name: string | null;
  client_name: string;
  revenue_excl_tax: number;
  revenue_incl_tax: number;
  payment_month: string | null;
  split_member_ids: string[] | null;
};

type Member = {
  id: string;
  name: string;
  is_settlement_participant: boolean;
};

type MemberRevenue = {
  memberId: string;
  memberName: string;
  amount: number;
  projects: { code: string; name: string | null; clientName: string; share: number }[];
};

export default async function RevenueSplitPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month } = await searchParams;
  const supabase = await createClient();

  const [{ data: projects }, { data: members }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, code, name, client_name, revenue_excl_tax, revenue_incl_tax, payment_month, split_member_ids")
      .not("payment_month", "is", null)
      .neq("status", "lost")
      .gt("revenue_incl_tax", 0)
      .order("payment_month", { ascending: false }),
    supabase
      .from("members")
      .select("id, name, is_settlement_participant")
      .eq("is_active", true)
      .order("name"),
  ]);

  const allMembers = (members ?? []) as Member[];
  const settlementIds = allMembers
    .filter((m) => m.is_settlement_participant)
    .map((m) => m.id);

  const allProjects = (projects ?? []) as Project[];

  const filtered = month
    ? allProjects.filter((p) => p.payment_month!.startsWith(month))
    : allProjects;

  const revenueByMonth = new Map<string, Map<string, MemberRevenue>>();

  for (const p of filtered) {
    const pm = p.payment_month!.slice(0, 7);
    const splitIds = p.split_member_ids && p.split_member_ids.length > 0
      ? p.split_member_ids
      : settlementIds;
    const share = splitIds.length > 0 ? Math.round(p.revenue_incl_tax / splitIds.length) : 0;

    if (!revenueByMonth.has(pm)) revenueByMonth.set(pm, new Map());
    const monthMap = revenueByMonth.get(pm)!;

    for (const memberId of splitIds) {
      const member = allMembers.find((m) => m.id === memberId);
      if (!member) continue;
      if (!monthMap.has(memberId)) {
        monthMap.set(memberId, {
          memberId,
          memberName: member.name,
          amount: 0,
          projects: [],
        });
      }
      const entry = monthMap.get(memberId)!;
      entry.amount += share;
      entry.projects.push({
        code: p.code,
        name: p.name,
        clientName: p.client_name,
        share,
      });
    }
  }

  const sortedMonths = [...revenueByMonth.keys()].sort().reverse();

  const grandTotals = new Map<string, number>();
  for (const monthMap of revenueByMonth.values()) {
    for (const [memberId, rev] of monthMap) {
      grandTotals.set(memberId, (grandTotals.get(memberId) ?? 0) + rev.amount);
    }
  }

  return (
    <div>
      <PageHeader
        title="個人別売上"
        description="入金月ごとの、メンバーごとの売上配分（税込）です。"
      />

      <FilterForm
        action="/revenue-split"
        clearHref={month ? "/revenue-split" : undefined}
        filters={[
          {
            name: "month",
            label: "入金月",
            value: month ?? "",
            options: [
              { value: "", label: "すべて" },
              ...monthOptions(allProjects.map((p) => p.payment_month)),
            ],
          },
        ]}
      />

      {!month && grandTotals.size > 0 && (
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-slate-900">累計</h2>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {allMembers
              .filter((m) => grandTotals.has(m.id))
              .map((m) => (
                <StatCard key={m.id} label={m.name} value={formatYen(grandTotals.get(m.id) ?? 0)} />
              ))}
          </div>
        </div>
      )}

      {sortedMonths.length === 0 && (
        <p className="mt-8 text-center text-slate-500">
          入金月が設定された案件がありません。
        </p>
      )}

      {sortedMonths.map((pm) => {
        const monthMap = revenueByMonth.get(pm)!;
        const memberRevs = [...monthMap.values()].sort((a, b) => b.amount - a.amount);
        const monthTotal = memberRevs.reduce((s, r) => s + r.amount, 0);

        return (
          <div key={pm} className="mt-6">
            <h2 className="flex items-baseline gap-2 text-sm font-semibold text-slate-700">
              {formatMonth(pm)}
              <span className="text-xs font-normal text-slate-500">
                合計 {formatYen(monthTotal)}
              </span>
            </h2>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className={theadRowClass}>
                    <th className={thClass}>メンバー</th>
                    <th className={`${thClass} text-right`}>売上配分</th>
                    <th className={thClass}>内訳</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {memberRevs.map((r) => (
                    <tr key={r.memberId} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{r.memberName}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700">
                        {formatYen(r.amount)}
                      </td>
                      <td className="min-w-64 px-3 py-2 text-slate-600">
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                          {r.projects.map((p) => (
                            <span key={p.code} className="tabular-nums">
                              {p.code} {p.name ?? clientLabel(p.clientName)}: {formatYen(p.share)}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
