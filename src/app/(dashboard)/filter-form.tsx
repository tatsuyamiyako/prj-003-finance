"use client";

import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { inputClass, secondaryButtonClass } from "./ui";

type Filter = {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  /** 絞り込み中なら色を付ける */
  active?: boolean;
};

/** 選んだ時点で結果に反映される絞り込み。search を渡すと文字検索も付く */
export function FilterForm({
  action,
  filters,
  search,
  hidden = {},
  clearHref,
}: {
  action: string;
  filters: Filter[];
  search?: { name: string; value: string; placeholder: string };
  hidden?: Record<string, string | undefined>;
  /** 絞り込み中だけ渡す。渡すと「条件をクリア」を表示する */
  clearHref?: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  // スマホでは場所を取るので、絞り込みは閉じておく
  const [open, setOpen] = useState(!!clearHref);

  // 「条件をクリア」や戻る操作で URL が変わったとき、選択欄の表示も合わせる
  const current = JSON.stringify([...filters, ...(search ? [search] : [])].map((f) => [f.name, f.value]));
  useEffect(() => {
    for (const [name, value] of JSON.parse(current) as [string, string][]) {
      const el = ref.current?.elements.namedItem(name);
      if (el instanceof HTMLSelectElement || el instanceof HTMLInputElement) el.value = value;
    }
  }, [current]);

  return (
    <Form
      ref={ref}
      action={action}
      className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
    >
      {Object.entries(hidden).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <div className={`flex gap-2 ${search ? "" : "sm:hidden"}`}>
        {search && (
          <div className="relative min-w-0 flex-1 sm:w-64">
            <Search
              size={17}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              name={search.name}
              defaultValue={search.value}
              placeholder={search.placeholder}
              aria-label={`${search.placeholder}で検索（Enterで実行）`}
              className={`${inputClass} pl-9`}
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className={`${secondaryButtonClass} sm:hidden`}
        >
          <SlidersHorizontal size={16} />
          絞り込み
        </button>
      </div>
      <div className={`${open ? "grid" : "hidden"} grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end`}>
        {filters.map((f) => (
          <label key={f.name} className="block min-w-0">
            <span className="mb-1 block text-xs font-medium text-slate-600">{f.label}</span>
            <select
              name={f.name}
              defaultValue={f.value}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
              className={`${inputClass} ${f.active ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : ""}`}
            >
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {clearHref && (
          <Link
            href={clearHref}
            className="inline-flex items-center gap-1 py-2.5 text-sm font-medium text-brand-600 hover:underline"
          >
            <X size={15} />
            条件をクリア
          </Link>
        )}
      </div>
    </Form>
  );
}
