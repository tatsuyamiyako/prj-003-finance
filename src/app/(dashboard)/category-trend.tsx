"use client";

import { useState } from "react";
import { formatMonth, formatYen } from "@/lib/types";
import { axisStep, shortYen } from "./monthly-chart";

export type TrendSeries = { key: string; name: string; values: number[] };

// 隣り合う色が、色の見え方によらず区別できる並び。先頭から順に使う
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const REST_COLOR = "#64748b";
const TOTAL_COLOR = "#14245c";
const HEIGHT = 240;

function sumValues(series: TrendSeries[]) {
  return series[0].values.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
}

/** 金額の多いものだけを線にし、残りは「ほか」にまとめる（線が多いと読み取れないため） */
function toLines(series: TrendSeries[], restUnit: string, totalName?: string) {
  const top = series.length > COLORS.length + 1 ? series.slice(0, COLORS.length) : series;
  const rest = series.slice(top.length);
  const lines = top.map((s, i) => ({ ...s, color: COLORS[i] ?? REST_COLOR }));
  if (rest.length > 0) {
    lines.push({
      key: "rest",
      name: `ほか${rest.length}${restUnit}`,
      values: sumValues(rest),
      color: REST_COLOR,
    });
  }
  if (totalName && series.length > 1) {
    lines.unshift({ key: "total", name: totalName, values: sumValues(series), color: TOTAL_COLOR });
  }
  return lines;
}

/** 月の推移の折れ線グラフ。series は1つ以上で金額の多い順、values は months と同じ並び */
export function CategoryTrend({
  months,
  series,
  restUnit = "項目",
  totalName,
}: {
  months: string[];
  series: TrendSeries[];
  /** 「ほか3項目」の数え方 */
  restUnit?: string;
  /** 渡すと、全部を足した線も加える */
  totalName?: string;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [active, setActive] = useState<number | null>(null);

  const lines = toLines(series, restUnit, totalName);
  const visible = lines.filter((l) => !hidden.includes(l.key));
  const max = Math.max(0, ...visible.flatMap((l) => l.values));
  const step = axisStep(max);
  const top = Math.max(1, Math.ceil(max / step)) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const xOf = (i: number) => ((i + 0.5) / months.length) * 100;
  const yOf = (value: number) => HEIGHT - (value / top) * HEIGHT;

  function toggle(key: string) {
    setHidden(hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]);
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {lines.map((l) => {
          const on = !hidden.includes(l.key);
          return (
            <button
              key={l.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(l.key)}
              className={`flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs ${
                on
                  ? "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  : "border-slate-200 bg-slate-50 text-slate-500 line-through hover:bg-slate-100"
              }`}
            >
              <span
                aria-hidden
                className="h-0.5 w-4 rounded-full"
                style={{ backgroundColor: on ? l.color : "#cbd5e1" }}
              />
              {l.name}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">名前を押すと、その線を隠したり戻したりできます。</p>

      <div
        className="relative mt-5 pl-12"
        style={{ height: HEIGHT + 24 }}
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <div
            key={t}
            aria-hidden
            className={`absolute left-12 right-0 border-t ${t === 0 ? "border-slate-300" : "border-slate-100"}`}
            style={{ top: yOf(t) }}
          >
            <span className="absolute -left-12 w-10 -translate-y-1/2 text-right text-[11px] tabular-nums text-slate-500">
              {shortYen(t)}
            </span>
          </div>
        ))}

        <div className="relative" style={{ height: HEIGHT + 24 }}>
          {active !== null && (
            <div
              aria-hidden
              className="absolute top-0 w-px bg-slate-300"
              style={{ left: `${xOf(active)}%`, height: HEIGHT }}
            />
          )}
          <svg
            aria-hidden
            className="absolute inset-x-0 top-0 w-full overflow-visible"
            height={HEIGHT}
            viewBox={`0 0 100 ${HEIGHT}`}
            preserveAspectRatio="none"
          >
            {/* 先頭の線が上に重なるよう、少ない方から描く */}
            {visible.toReversed().map((l) => (
              <polyline
                key={l.key}
                points={l.values.map((v, i) => `${xOf(i)},${yOf(v)}`).join(" ")}
                fill="none"
                stroke={l.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {visible.toReversed().map((l) =>
            l.values.map((v, i) => (
              <span
                key={`${l.key}-${i}`}
                aria-hidden
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${
                  active === i ? "h-2.5 w-2.5" : "h-2 w-2"
                }`}
                style={{ left: `${xOf(i)}%`, top: yOf(v), backgroundColor: l.color }}
              />
            )),
          )}

          <div className="absolute inset-0 flex">
            {months.map((m, i) => (
              <div
                key={m}
                tabIndex={0}
                role="img"
                aria-label={`${formatMonth(m)} ${visible
                  .map((l) => `${l.name} ${formatYen(l.values[i])}`)
                  .join("、")}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="flex min-w-0 flex-1 items-end justify-center rounded outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
              >
                <span className="text-[11px] text-slate-500">
                  {Number(m.slice(5, 7))}
                  <span className="hidden sm:inline">月</span>
                </span>
              </div>
            ))}
          </div>

          {active !== null && visible.length > 0 && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-48 rounded-lg bg-white p-3 text-xs text-slate-900 shadow-lg ring-1 ring-slate-900/10"
              style={
                active < months.length / 2
                  ? { left: `calc(${xOf(active)}% + 12px)` }
                  : { right: `calc(${100 - xOf(active)}% + 12px)` }
              }
            >
              <p className="font-bold">{formatMonth(months[active])}</p>
              {visible
                .toSorted((a, b) => b.values[active] - a.values[active])
                .map((l) => (
                  <p key={l.key} className="mt-1 flex items-center gap-2 tabular-nums">
                    <span
                      aria-hidden
                      className="h-0.5 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: l.color }}
                    />
                    <span className="flex-1 text-slate-600">{l.name}</span>
                    {formatYen(l.values[active])}
                  </p>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
