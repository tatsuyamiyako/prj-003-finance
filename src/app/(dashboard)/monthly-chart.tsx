"use client";

import { useState } from "react";
import { formatYen, formatMonth } from "@/lib/types";

export type MonthlyPoint = { month: string; revenue: number; cost: number };

const HEIGHT = 200;

/** 目盛りが 1・2・5 の倍数になるように上限を決める */
export function axisStep(max: number) {
  const rough = Math.max(max, 1) / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 5, 10].find((n) => n * unit >= rough) ?? 10) * unit;
}

export function shortYen(value: number) {
  return value >= 10000 ? `${(value / 10000).toLocaleString("ja-JP")}万` : value.toLocaleString("ja-JP");
}

/** 月ごとの売上と経費の棒グラフ。数値は下の月次の表でも確認できる */
export function MonthlyChart({ points }: { points: MonthlyPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...points.flatMap((p) => [p.revenue, p.cost]));
  const step = axisStep(max);
  const top = Math.max(1, Math.ceil(max / step)) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const shown = active === null ? null : points[active];

  return (
    <div>
      <div className="flex gap-5 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-sales" />
          売上
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cost" />
          経費
        </span>
      </div>
      <div className="relative mt-4 pl-12" style={{ height: HEIGHT + 24 }} onMouseLeave={() => setActive(null)}>
        {ticks.map((t) => (
          <div
            key={t}
            aria-hidden
            className={`absolute left-12 right-0 border-t ${t === 0 ? "border-slate-300" : "border-slate-100"}`}
            style={{ top: HEIGHT - (t / top) * HEIGHT }}
          >
            <span className="absolute -left-12 w-10 -translate-y-1/2 text-right text-[11px] tabular-nums text-slate-500">
              {shortYen(t)}
            </span>
          </div>
        ))}
        <div className="relative flex" style={{ height: HEIGHT + 24 }}>
          {points.map((p, i) => (
            <div
              key={p.month}
              tabIndex={0}
              role="img"
              aria-label={`${formatMonth(p.month)} 売上 ${formatYen(p.revenue)}、経費 ${formatYen(p.cost)}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className={`min-w-0 flex-1 rounded-t-md outline-none ${active === i ? "bg-brand-50" : ""}`}
            >
              <div className="flex items-end justify-center gap-0.5 px-1" style={{ height: HEIGHT }}>
                {(["revenue", "cost"] as const).map((key) => (
                  <div
                    key={key}
                    className={`w-full max-w-5 rounded-t ${key === "revenue" ? "bg-sales" : "bg-cost"}`}
                    style={{ height: (p[key] / top) * HEIGHT, minHeight: p[key] > 0 ? 2 : 0 }}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-center text-[11px] text-slate-500">
                {Number(p.month.slice(5, 7))}
                <span className="hidden sm:inline">月</span>
              </p>
            </div>
          ))}
        </div>
        {shown && active !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-44 rounded-lg bg-slate-900 p-3 text-xs text-white shadow-lg"
            style={
              active < points.length / 2
                ? { left: `calc(3rem + (100% - 3rem) * ${(active + 1) / points.length} + 6px)` }
                : { right: `calc((100% - 3rem) * ${(points.length - active) / points.length} + 6px)` }
            }
          >
            <p className="font-bold">{formatMonth(shown.month)}</p>
            {[
              ["売上", shown.revenue],
              ["経費", shown.cost],
              ["差引", shown.revenue - shown.cost],
            ].map(([label, value]) => (
              <p key={label} className="mt-1 flex justify-between tabular-nums">
                <span className="text-slate-300">{label}</span>
                {formatYen(value as number)}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
