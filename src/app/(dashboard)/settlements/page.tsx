import { createClient } from "@/lib/supabase/server";
import { formatYen, formatMonth } from "@/lib/types";
import { SettleButton } from "./settle-button";
import { Badge, PageHeader, thClass, theadRowClass } from "../ui";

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
  const rows = (data ?? []) as BalanceRow[];
  const months = [...new Set(rows.map((r) => r.month))];

  return (
    <div>
      <PageHeader
        title="立替精算"
        description="立て替えた額と負担額の差から、受け取る人と支払う人を月ごとに計算します。"
      />

      {months.length === 0 && (
        <p className="mt-8 text-center text-sm text-slate-500">
          経費データが登録されるとここに精算情報が表示されます。
        </p>
      )}

      {months.map((month) => {
        const monthRows = rows.filter((r) => r.month === month);
        const unsettled = monthRows.filter((r) => !r.is_settled).length;
        return (
          // 精算が終わった月は閉じておく
          <details
            key={month}
            open={unsettled > 0}
            className="mt-4 overflow-hidden rounded-lg border border-slate-200"
          >
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50">
              <span className="mr-3">{formatMonth(month)}</span>
              {unsettled > 0 ? (
                <Badge tone="amber">未精算 {unsettled}人</Badge>
              ) : (
                <Badge tone="green">精算済み</Badge>
              )}
            </summary>
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className={theadRowClass}>
                    <th className={thClass}>メンバー</th>
                    <th className={`${thClass} text-right`}>精算額</th>
                    <th className={`${thClass} hidden text-right sm:table-cell`}>立替額</th>
                    <th className={`${thClass} hidden text-right sm:table-cell`}>負担額</th>
                    <th className={thClass}>精算</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthRows.map((r) => (
                    <tr key={r.member_id}>
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                        {r.name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <Balance value={Math.round(r.balance)} />
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500 sm:hidden">
                          立替 {formatYen(r.paid_amount)}
                          <br />
                          負担 {formatYen(r.fair_share)}
                        </p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-600 sm:table-cell">
                        {formatYen(r.paid_amount)}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-600 sm:table-cell">
                        {formatYen(r.fair_share)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
                          {r.is_settled && <Badge tone="green">精算済</Badge>}
                          <SettleButton
                            month={r.month}
                            memberId={r.member_id}
                            memberName={r.name}
                            balance={r.balance}
                            isSettled={r.is_settled}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </div>
  );
}

function Balance({ value }: { value: number }) {
  if (value === 0) return <span className="text-slate-500">なし</span>;
  const receives = value > 0;
  return (
    <span className={receives ? "text-emerald-700" : "text-red-700"}>
      <span className="mr-2 text-xs">{receives ? "受け取る" : "支払う"}</span>
      <span className="font-semibold tabular-nums">{formatYen(Math.abs(value))}</span>
    </span>
  );
}
