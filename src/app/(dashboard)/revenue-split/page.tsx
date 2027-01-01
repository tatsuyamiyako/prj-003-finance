import { PieChart } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { type Member, formatYen, formatMonth, monthOptions, clientLabel } from "@/lib/types";
import { isMemberOn } from "@/lib/members";
import { FilterForm } from "../filter-form";
import { Avatar, EmptyState, PageHeader, cardClass } from "../ui";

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
      .select("*")
      .eq("is_active", true)
      .order("name"),
  ]);

  const allMembers = (members ?? []) as Member[];
  // 割り勘対象が「全員」の案件は、入金月の初日に在籍していた人で分ける
  const participantIdsOn = (date: string) =>
    allMembers
      .filter((m) => m.is_settlement_participant && isMemberOn(m, date))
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
      : participantIdsOn(p.payment_month!);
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

      <div className={`${cardClass} mt-5 p-4 sm:p-5`}>
        <FilterForm
          action="/revenue-split"
          clearHref={month ? "/revenue-split" : undefined}
          filters={[
            {
              name: "month",
              label: "入金月",
              value: month ?? "",
              active: !!month,
              options: [
                { value: "", label: "すべて" },
                ...monthOptions(allProjects.map((p) => p.payment_month)),
              ],
            },
          ]}
        />
      </div>

      {!month && grandTotals.size > 0 && (
        <section aria-label="累計" className="mt-5 rounded-2xl bg-brand-600 p-5 text-white sm:p-6">
          <h2 className="text-sm font-bold text-brand-100">累計</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {allMembers
              .filter((m) => grandTotals.has(m.id))
              .map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-xl bg-white/10 p-4">
                  <span className="rounded-full ring-2 ring-white/70">
                    <Avatar name={m.name} round />
                  </span>
                  <span>
                    <span className="block text-sm text-brand-100">{m.name}</span>
                    <span className="block text-2xl font-bold tabular-nums">
                      {formatYen(grandTotals.get(m.id) ?? 0)}
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {sortedMonths.length === 0 && (
        <EmptyState icon={PieChart}>入金月が設定された案件がありません。</EmptyState>
      )}

      {sortedMonths.map((pm) => {
        const memberRevs = [...revenueByMonth.get(pm)!.values()].sort((a, b) => b.amount - a.amount);
        const monthTotal = memberRevs.reduce((s, r) => s + r.amount, 0);

        return (
          <section key={pm} className={`${cardClass} mt-5 p-5 sm:p-6`}>
            <h2 className="flex items-baseline justify-between gap-2 text-lg font-bold text-slate-900">
              {formatMonth(pm)}
              <span className="text-sm font-medium tabular-nums text-slate-600">
                合計 {formatYen(monthTotal)}
              </span>
            </h2>
            <ul className="mt-4 space-y-5">
              {memberRevs.map((r) => (
                <li key={r.memberId}>
                  <div className="flex items-center gap-3">
                    <Avatar name={r.memberName} round />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-bold text-slate-900">{r.memberName}</span>
                        <span className="text-lg font-bold tabular-nums text-slate-900">
                          {formatYen(r.amount)}
                        </span>
                      </div>
                      <div aria-hidden className="mt-1 h-2 rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-sales"
                          style={{ width: `${monthTotal > 0 ? (r.amount / monthTotal) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-1.5 pl-12">
                    {r.projects.map((p) => (
                      <li
                        key={p.code}
                        className="rounded-md bg-slate-100 px-2 py-1 text-xs tabular-nums text-slate-700"
                      >
                        {p.name || clientLabel(p.clientName)} {formatYen(p.share)}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
