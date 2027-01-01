import Link from "next/link";
import { Info, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { formatMonth, formatPercent, formatYen, clientLabel, type ProjectProfit } from "@/lib/types";
import {
  CLIENT_TIERS,
  marginOf,
  rankByMargin,
  type ClientSummary,
  type Totals,
  type summarizeBusinesses,
} from "@/lib/analysis";
import { Avatar, StatusBadge, cardClass, thClass, theadRowClass } from "./ui";

const summaryClass =
  "cursor-pointer px-5 py-4 text-sm font-medium text-brand-600 hover:bg-brand-50/60 sm:px-6";

function percentOf(part: number, whole: number) {
  return whole > 0 ? part / whole : 0;
}

export function MarginBar({ margin }: { margin: number | null }) {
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

/** 利益率と、その根拠になる経費がどれだけ紐付いているか */
function MarginWithCoverage({ totals }: { totals: Totals }) {
  const margin = marginOf(totals);
  return (
    <span className="block">
      <span className="block text-base font-bold tabular-nums text-slate-900">
        {margin === null ? "—" : formatPercent(margin)}
      </span>
      <span className="block whitespace-nowrap text-xs text-slate-500">
        {totals.withCost === 0
          ? "経費の登録なし"
          : `経費あり ${totals.withCost}/${totals.projects}件`}
      </span>
    </span>
  );
}

function ProjectName({ project: p }: { project: ProjectProfit }) {
  return (
    <div className="min-w-0">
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
  );
}

function RankList({
  title,
  icon: Icon,
  iconColor,
  barColor,
  rows,
}: {
  title: string;
  icon: LucideIcon;
  iconColor: string;
  barColor: string;
  rows: ProjectProfit[];
}) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-white ${iconColor}`}>
          <Icon size={16} />
        </span>
        {title}
      </h3>
      <ol className="mt-2 divide-y divide-slate-100">
        {rows.map((p) => {
          const margin = Number(p.gross_margin);
          return (
            <li key={p.project_id} className="py-3">
              <div className="flex items-start gap-3">
                <Avatar name={p.client_name} />
                <div className="min-w-0 flex-1 text-sm">
                  <ProjectName project={p} />
                </div>
                <p
                  className={`shrink-0 text-xl font-bold tabular-nums ${
                    margin < 0 ? "text-rose-700" : "text-slate-900"
                  }`}
                >
                  {formatPercent(margin)}
                </p>
              </div>
              <div className="mt-2 pl-12">
                <div aria-hidden className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, margin * 100))}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span className="tabular-nums">
                    売上 {formatYen(p.revenue_excl_tax)} ・ 経費 {formatYen(p.cost)}
                  </span>
                  <StatusBadge status={p.status} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ProjectMargins({
  projects,
  unlinkedCost,
  undatedCount,
}: {
  projects: ProjectProfit[];
  /** 期間内の、案件に紐付いていない経費 */
  unlinkedCost: number;
  /** 売上月が未入力で、期間の集計に入らない案件の数 */
  undatedCount: number;
}) {
  const { ranked, low, high } = rankByMargin(projects);
  const noCost = projects.filter((p) => Number(p.revenue_excl_tax) > 0 && Number(p.cost) === 0);
  const noRevenue = projects.filter((p) => Number(p.revenue_excl_tax) <= 0);
  const costOnly = noRevenue.filter((p) => Number(p.cost) > 0);
  const notes = [
    noCost.length > 0 &&
      `経費が1件も紐付いていない案件が${noCost.length}件あります。計算上100%になるため、順位から外しています。`,
    unlinkedCost > 0 &&
      `案件に紐付いていない経費 ${formatYen(unlinkedCost)} は入っていません。案件の経費が混ざっていると、利益率は実際より高く出ます。`,
    costOnly.length > 0 &&
      `経費はあるのに売上が0円の案件が${costOnly.length}件あります（${costOnly.map((p) => p.code).join("、")}）。`,
    undatedCount > 0 && `売上月が未入力の案件${undatedCount}件は、この期間の集計に入っていません。`,
  ].filter((n) => n !== false);

  return (
    <section aria-label="案件の利益率" className={`${cardClass} mt-5 overflow-hidden`}>
      <div className="p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">案件の利益率</h2>
        <p className="mt-1 text-xs text-slate-500">
          売上（税抜）から、案件に紐付けた経費を引いて残る割合です。
        </p>
        {ranked.length > 0 ? (
          <div className="mt-5 grid gap-x-10 gap-y-7 lg:grid-cols-2">
            <RankList
              title="利益率が低い案件"
              icon={TrendingDown}
              iconColor="bg-rose-600"
              barColor="bg-rose-500"
              rows={low}
            />
            {high.length > 0 && (
              <RankList
                title="利益率が高い案件"
                icon={TrendingUp}
                iconColor="bg-emerald-600"
                barColor="bg-emerald-500"
                rows={high}
              />
            )}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-slate-500">
            この期間に、売上と経費の両方が入った案件はありません。
          </p>
        )}
        {notes.length > 0 && (
          <div className="mt-5 flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
            <Info size={18} aria-hidden className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <ul className="space-y-1.5">
                {notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              {unlinkedCost > 0 && (
                <Link
                  href="/expenses?month=all"
                  className="mt-2 inline-block font-medium text-brand-600 hover:underline"
                >
                  経費の一覧で案件を紐付ける
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
      {projects.length > 0 && (
        <details className="border-t border-slate-100">
          <summary className={summaryClass}>すべての案件を見る（{projects.length}件）</summary>
          <ProjectTable rows={[...ranked, ...noCost, ...noRevenue]} />
        </details>
      )}
    </section>
  );
}

function ProjectTable({ rows }: { rows: ProjectProfit[] }) {
  return (
    <div className="overflow-x-auto border-t border-slate-100">
      <table className="min-w-full text-sm">
        <thead>
          <tr className={theadRowClass}>
            <th className={thClass}>案件</th>
            <th className={thClass}>ステータス</th>
            <th className={thClass}>売上月</th>
            <th className={`${thClass} text-right`}>売上（税抜）</th>
            <th className={`${thClass} text-right`}>経費</th>
            <th className={`${thClass} text-right`}>利益</th>
            <th className={thClass}>利益率</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((p) => (
            <tr key={p.project_id} className="hover:bg-brand-50/60">
              <td className="min-w-64 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Avatar name={p.client_name} />
                  <ProjectName project={p} />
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
                {Number(p.cost) > 0 ? (
                  <MarginBar margin={p.gross_margin} />
                ) : (
                  <span className="text-slate-500">経費の登録なし</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ClientMix({ clients }: { clients: ClientSummary[] }) {
  const revenue = clients.reduce((s, c) => s + c.totals.revenue, 0);
  const tiers = CLIENT_TIERS.map((t) => {
    const members = clients.filter((c) => c.tier === t.value);
    return { ...t, members, count: members.length, revenue: members.reduce((s, c) => s + c.totals.revenue, 0) };
  });
  const [loyal, ...others] = tiers;

  return (
    <section aria-label="顧客の内訳" className={`${cardClass} overflow-hidden`}>
      <div className="p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">ロイヤル顧客と新規顧客</h2>
        <p className="mt-1 text-xs text-slate-500">
          受注回数は全期間で数え、失注と売上0円の案件は除きます。売上は表示中の期間です。
        </p>
        {clients.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">この期間に売上のある顧客はいません。</p>
        ) : (
          <>
            <div aria-hidden className="mt-5 space-y-2.5">
              {(
                [
                  ["売上", "revenue", revenue],
                  ["顧客数", "count", clients.length],
                ] as const
              ).map(([label, key, whole]) => (
                <div key={key} className="flex items-center gap-3">
                  <span className="w-12 shrink-0 text-xs text-slate-600">{label}</span>
                  <div className="flex h-4 flex-1 gap-0.5 overflow-hidden rounded-full">
                    {tiers.map(
                      (t) =>
                        t[key] > 0 && (
                          <div
                            key={t.value}
                            className={t.color}
                            style={{ width: `${percentOf(t[key], whole) * 100}%` }}
                          />
                        ),
                    )}
                  </div>
                </div>
              ))}
            </div>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 font-medium">区分</th>
                  <th className="py-2 text-right font-medium">売上</th>
                  <th className="py-2 text-right font-medium">顧客数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tiers.map((t) => (
                  <tr key={t.value}>
                    <td className="py-2.5">
                      <span className="flex items-center gap-2 font-bold text-slate-900">
                        <span className={`h-3 w-3 shrink-0 rounded-sm ${t.color}`} />
                        {t.label}
                      </span>
                      <span className="block pl-5 text-xs text-slate-500">{t.rule}</span>
                    </td>
                    <td className="py-2.5 text-right tabular-nums">
                      <span className="block text-base font-bold text-slate-900">
                        {formatPercent(percentOf(t.revenue, revenue))}
                      </span>
                      <span className="text-xs text-slate-600">{formatYen(t.revenue)}</span>
                    </td>
                    <td className="py-2.5 text-right tabular-nums">
                      <span className="block text-base font-bold text-slate-900">
                        {formatPercent(percentOf(t.count, clients.length))}
                      </span>
                      <span className="text-xs text-slate-600">{t.count}社</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 className="mt-6 text-sm font-bold text-slate-900">ロイヤル顧客</h3>
            {loyal.count > 0 ? (
              <ClientList clients={loyal.members} revenue={revenue} />
            ) : (
              <p className="py-4 text-sm text-slate-500">{loyal.rule}の顧客はまだいません。</p>
            )}
          </>
        )}
      </div>
      {others.map(
        (t) =>
          t.count > 0 && (
            <details key={t.value} className="border-t border-slate-100">
              <summary className={summaryClass}>
                {t.label}の顧客を見る（{t.count}社）
              </summary>
              <div className="px-5 pb-5 sm:px-6">
                <ClientList clients={t.members} revenue={revenue} />
              </div>
            </details>
          ),
      )}
    </section>
  );
}

function ClientList({ clients, revenue }: { clients: ClientSummary[]; revenue: number }) {
  return (
    <ul className="divide-y divide-slate-100">
      {clients.map((c) => (
        <li key={c.name} className="flex items-start gap-3 py-3 text-sm">
          <Avatar name={c.name} />
          <div className="min-w-0 flex-1">
            <Link
              href={`/projects?client=${encodeURIComponent(c.name)}`}
              className="font-bold text-slate-900 hover:text-brand-600"
            >
              {clientLabel(c.name)}
            </Link>
            <p className="text-xs tabular-nums text-slate-600">
              受注{c.orders}回 ・ {formatYen(c.totals.revenue)}（売上の
              {formatPercent(percentOf(c.totals.revenue, revenue))}）
            </p>
            {c.names.length > 1 && (
              <p className="mt-0.5 text-xs text-slate-500">
                {c.names.slice(1).map((name) => (
                  <Link
                    key={name}
                    href={`/projects?client=${encodeURIComponent(name)}`}
                    className="text-brand-600 hover:underline"
                  >
                    「{name}」
                  </Link>
                ))}
                も同じ顧客として集計
              </p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <span className="text-xs text-slate-500">利益率</span>
            <MarginWithCoverage totals={c.totals} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BusinessMix({
  businesses,
}: {
  businesses: ReturnType<typeof summarizeBusinesses>;
}) {
  const revenue = businesses.reduce((s, b) => s + b.totals.revenue, 0);
  return (
    <section aria-label="事業の内訳" className={`${cardClass} p-5 sm:p-6`}>
      <h2 className="text-base font-bold text-slate-900">事業ごとの売上と利益率</h2>
      <p className="mt-1 text-xs text-slate-500">
        「経費あり」が少ない事業ほど、利益率は実際より高く出ます。
      </p>
      {businesses.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-500">この期間の案件はありません。</p>
      )}
      <ul className="mt-3 divide-y divide-slate-100">
        {businesses.map(({ name, totals }) => {
          const share = percentOf(totals.revenue, revenue);
          return (
            <li key={name ?? ""} className="py-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">{name ?? "事業が未設定"}</p>
                  <p className="text-xs tabular-nums text-slate-600">
                    {formatYen(totals.revenue)} ・ {totals.projects}件
                  </p>
                </div>
                <div className="flex shrink-0 gap-5 text-right">
                  <div>
                    <span className="text-xs text-slate-500">売上の割合</span>
                    <span className="block text-base font-bold tabular-nums text-slate-900">
                      {formatPercent(share)}
                    </span>
                  </div>
                  <div className="w-24">
                    <span className="text-xs text-slate-500">利益率</span>
                    <MarginWithCoverage totals={totals} />
                  </div>
                </div>
              </div>
              <div aria-hidden className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${name === null ? "bg-slate-400" : "bg-sales"}`}
                  style={{ width: `${share * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
