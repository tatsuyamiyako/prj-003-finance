import { ArrowLeftRight, ArrowRight, ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { hasLeftBy } from "@/lib/members";
import { todayInJapan } from "@/lib/project-views";
import { formatYen, formatMonth } from "@/lib/types";
import { SettleButton } from "./settle-button";
import { calcTransfers } from "./transfers";
import { Avatar, Badge, EmptyState, PageHeader, cardClass } from "../ui";

type BalanceRow = {
  month: string;
  member_id: string;
  name: string;
  paid_amount: number;
  fair_share: number;
  balance: number;
  is_settled: boolean;
};

export default async function SettlementsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("advance_balances")
    .select("*")
    .order("month", { ascending: false });
  // 離脱後の月は表示しない。ただし立替・負担・精算の記録があれば、金額が合わなくなるため残す
  const rows = ((data ?? []) as BalanceRow[]).filter(
    (r) =>
      !hasLeftBy(r.member_id, r.month) ||
      r.is_settled ||
      Number(r.paid_amount) !== 0 ||
      Number(r.fair_share) !== 0,
  );
  const months = [...new Set(rows.map((r) => r.month))];
  const thisMonth = todayInJapan().slice(0, 7);
  const upcoming = months.filter((m) => m.slice(0, 7) > thisMonth);
  const current = months.filter((m) => m.slice(0, 7) <= thisMonth);

  return (
    <div>
      <PageHeader
        title="立替精算"
        description="立て替えた額と負担額の差から、誰が誰にいくら払うかを月ごとに計算します。"
      />

      {months.length === 0 && (
        <EmptyState icon={ArrowLeftRight}>
          経費データが登録されるとここに精算情報が表示されます。
        </EmptyState>
      )}

      {current.map((month) => (
        <MonthCard key={month} month={month} rows={rows.filter((r) => r.month === month)} />
      ))}

      {upcoming.length > 0 && (
        <details className="group/upcoming mt-6">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-1 text-sm font-bold text-slate-600">
            <ChevronDown size={17} className="-rotate-90 group-open/upcoming:rotate-0" />
            先の月の予定（{upcoming.length}か月分）
          </summary>
          {upcoming.map((month) => (
            <MonthCard key={month} month={month} rows={rows.filter((r) => r.month === month)} closed />
          ))}
        </details>
      )}
    </div>
  );
}

function MonthCard({
  month,
  rows,
  closed = false,
}: {
  month: string;
  rows: BalanceRow[];
  closed?: boolean;
}) {
  const unsettled = rows.filter((r) => !r.is_settled);
  const balances = unsettled.map((r) => ({ name: r.name, balance: Math.round(r.balance) }));
  const transfers = calcTransfers(balances);
  // 端数の丸めで数円ずれるのは正常。それより大きいずれは、立替者が未入力の経費か、一部だけ精算済みのとき
  const gap = Math.abs(balances.reduce((s, b) => s + b.balance, 0));
  return (
    // 精算が終わった月は閉じておく
    <details open={!closed && unsettled.length > 0} className={`${cardClass} group mt-4`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 rounded-2xl px-5 py-4 hover:bg-brand-50/60">
        <ChevronDown size={18} className="-rotate-90 text-slate-400 group-open:rotate-0" />
        <span className="text-lg font-bold text-slate-900">{formatMonth(month)}</span>
        {unsettled.length > 0 ? (
          <Badge tone="amber">未精算 {unsettled.length}人</Badge>
        ) : (
          <Badge tone="green">精算済み</Badge>
        )}
      </summary>
      <div className="border-t border-slate-100 p-5">
        {transfers.length > 0 && (
          <div className="mb-5 rounded-xl bg-brand-50 p-4">
            <p className="text-xs font-bold text-brand-700">支払いの目安</p>
            <ul className="mt-2 space-y-2">
              {transfers.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex flex-wrap items-center gap-2.5 text-sm">
                  <Avatar name={t.from} round />
                  <span className="font-medium">{t.from}</span>
                  <ArrowRight size={17} aria-label="から" className="text-brand-600" />
                  <Avatar name={t.to} round />
                  <span className="font-medium">{t.to}</span>
                  <span className="ml-auto text-xl font-bold tabular-nums text-slate-900">
                    {formatYen(t.amount)}
                  </span>
                </li>
              ))}
            </ul>
            {gap > rows.length && (
              <p className="mt-3 text-xs text-slate-600">
                受け取る額と支払う額の合計が {formatYen(gap)}{" "}
                合いません。立替者が未入力の経費があるか、一部の人だけ精算済みです。
              </p>
            )}
          </div>
        )}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <li key={r.member_id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <Avatar name={r.name} round />
                <span className="flex-1 font-bold text-slate-900">{r.name}</span>
                {r.is_settled && <Badge tone="green">精算済</Badge>}
              </div>
              <Balance value={Math.round(r.balance)} />
              <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
                <div>
                  <dt>立て替えた額</dt>
                  <dd className="text-sm tabular-nums text-slate-900">{formatYen(r.paid_amount)}</dd>
                </div>
                <div>
                  <dt>負担する額</dt>
                  <dd className="text-sm tabular-nums text-slate-900">{formatYen(r.fair_share)}</dd>
                </div>
              </dl>
              <div className="mt-3">
                <SettleButton
                  month={r.month}
                  memberId={r.member_id}
                  memberName={r.name}
                  balance={r.balance}
                  isSettled={r.is_settled}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function Balance({ value }: { value: number }) {
  if (value === 0) return <p className="mt-3 text-lg font-bold text-slate-500">精算なし</p>;
  const receives = value > 0;
  return (
    <p className={`mt-3 flex items-baseline gap-2 ${receives ? "text-emerald-700" : "text-rose-700"}`}>
      <span className="text-sm font-bold">{receives ? "受け取る" : "支払う"}</span>
      <span className="text-2xl font-bold tabular-nums">{formatYen(Math.abs(value))}</span>
    </p>
  );
}
