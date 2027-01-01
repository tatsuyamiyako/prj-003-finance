import Link from "next/link";
import { formatMonth, formatPercent, formatYen } from "@/lib/types";
import {
  totalByCategory,
  totalByDescription,
  trendByCategory,
  trendByDescription,
  type Breakdown,
} from "@/lib/expense-categories";
import { CategoryIcon } from "./category-icon";
import { CategoryTrend } from "./category-trend";
import { cardClass, thClass, theadRowClass } from "./ui";

/** 項目ごとの金額の棒。行を押すと、その項目の経費だけを見られる */
export function CategoryBars({
  rows,
  hrefFor,
  selected,
}: {
  rows: Breakdown[];
  hrefFor: (key: string) => string;
  selected?: string;
}) {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const max = Math.max(...rows.map((r) => r.amount));
  return (
    <ul className="-mx-2">
      {rows.map((r) => (
        <li key={r.key}>
          <Link
            href={hrefFor(r.key)}
            aria-current={selected === r.key || undefined}
            className={`flex items-center gap-3 rounded-lg px-2 py-2 ${
              selected === r.key ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-brand-50/60"
            }`}
          >
            <CategoryIcon name={r.name} small />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate text-slate-700">
                  {r.name}
                  <span className="ml-1.5 text-xs text-slate-500">{r.count}件</span>
                </span>
                <span className="flex shrink-0 items-baseline tabular-nums">
                  <span className="font-bold text-slate-900">{formatYen(r.amount)}</span>
                  <span className="w-14 text-right text-xs text-slate-600">
                    {formatPercent(total > 0 ? r.amount / total : 0)}
                  </span>
                </span>
              </span>
              <span aria-hidden className="mt-1.5 block h-2 rounded-full bg-slate-100">
                <span
                  className="block h-full min-w-1 rounded-full bg-cost"
                  style={{ width: `${max > 0 ? (r.amount / max) * 100 : 0}%` }}
                />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 内容ごとの金額。金額の大きいものから limit 件だけ並べる */
export function DescriptionList({ rows, limit = 8 }: { rows: Breakdown[]; limit?: number }) {
  const rest = rows.slice(limit);
  return (
    <ol className="divide-y divide-slate-100 text-sm">
      {rows.slice(0, limit).map((r) => (
        <li key={r.key} className="flex items-baseline justify-between gap-3 py-2.5">
          <span className="min-w-0 text-slate-700">
            {r.name}
            {r.count > 1 && <span className="ml-1.5 text-xs text-slate-500">{r.count}回</span>}
          </span>
          <span className="shrink-0 font-bold tabular-nums text-slate-900">{formatYen(r.amount)}</span>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="flex items-baseline justify-between gap-3 py-2.5 text-slate-500">
          ほか{rest.length}種類
          <span className="tabular-nums">{formatYen(rest.reduce((s, r) => s + r.amount, 0))}</span>
        </li>
      )}
    </ol>
  );
}

/** ダッシュボードの「経費の内訳」。rows は期間内の経費（実費請求を除く） */
export function ExpenseMix({
  rows,
  months,
  period,
}: {
  rows: Parameters<typeof totalByCategory>[0];
  /** 表示中の月（YYYY-MM）。古い順 */
  months: string[];
  /** 経費の画面に渡す期間 */
  period: string;
}) {
  const categories = trendByCategory(rows, months);
  const hrefFor = (key: string) => `/expenses?month=${period}&category=${key}`;

  return (
    <section aria-label="経費の内訳" className={`${cardClass} mt-5 overflow-hidden`}>
      <div className="p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">経費の内訳</h2>
        <p className="mt-1 text-xs text-slate-500">
          項目を押すと、その経費の一覧を見られます。お客さんに実費で請求する経費は除いています。
        </p>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">この期間の経費はありません。</p>
        ) : (
          <div className="mt-4 grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-1 text-sm font-bold text-slate-900">項目別</h3>
              <CategoryBars rows={categories} hrefFor={hrefFor} />
            </div>
            <div>
              <h3 className="mb-1 text-sm font-bold text-slate-900">金額の大きい内容</h3>
              <DescriptionList rows={totalByDescription(rows)} limit={10} />
            </div>
          </div>
        )}
      </div>
      {rows.length > 0 && months.length > 1 && (
        <details className="border-t border-slate-100">
          <summary className="cursor-pointer px-5 py-4 text-sm font-medium text-brand-600 hover:bg-brand-50/60 sm:px-6">
            項目ごとの月の推移を見る
          </summary>
          <div className="border-t border-slate-100 p-5 sm:p-6">
            <CategoryTrend months={months} series={categories} />
          </div>
          <details className="border-t border-slate-100">
            <summary className="cursor-pointer px-5 py-4 text-sm font-medium text-brand-600 hover:bg-brand-50/60 sm:px-6">
              すべての項目の金額を表で見る
            </summary>
            <div className="overflow-x-auto border-t border-slate-100">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className={theadRowClass}>
                    <th className={`${thClass} sticky left-0 bg-white`}>項目</th>
                    {months.map((m) => (
                      <th key={m} className={`${thClass} text-right`}>
                        {formatMonth(m)}
                      </th>
                    ))}
                    <th className={`${thClass} text-right`}>合計</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((c) => (
                    <tr key={c.key}>
                      <th className="sticky left-0 whitespace-nowrap bg-white px-4 py-3 text-left font-medium text-slate-900">
                        {c.name}
                      </th>
                      {months.map((m, i) => {
                        const amount = c.values[i];
                        return (
                          <td
                            key={m}
                            className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600"
                          >
                            {amount ? formatYen(amount) : "—"}
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                        {formatYen(c.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </details>
      )}
    </section>
  );
}

/** ダッシュボードの「固定費の推移」。rows は期間内の固定費 */
export function FixedCosts({
  rows,
  months,
  period,
}: {
  rows: Parameters<typeof totalByCategory>[0];
  months: string[];
  period: string;
}) {
  return (
    <section aria-label="固定費の推移" className={`${cardClass} mt-5 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-base font-bold text-slate-900">固定費の推移</h2>
        {rows.length > 0 && (
          <Link
            href={`/expenses?month=${period}&type=fixed`}
            className="text-sm font-medium text-brand-600 hover:underline"
          >
            固定費の一覧を見る
          </Link>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        経費の入力で、種別を「固定費」にしたものだけを集計しています。
      </p>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">この期間の固定費はありません。</p>
      ) : (
        <div className="mt-4 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {months.length > 1 && (
            <CategoryTrend
              months={months}
              series={trendByDescription(rows, months)}
              restUnit="種類"
              totalName="固定費の合計"
            />
          )}
          <div>
            <h3 className="mb-1 text-sm font-bold text-slate-900">期間の合計</h3>
            <DescriptionList rows={totalByDescription(rows)} limit={8} />
          </div>
        </div>
      )}
    </section>
  );
}
