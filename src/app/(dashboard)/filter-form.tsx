"use client";

import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { inputClass } from "./ui";

type Filter = {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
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
      className="mt-4 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap"
    >
      {Object.entries(hidden).map(
        ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      {search && (
        <div className="col-span-2 flex gap-2 sm:w-80">
          <input
            type="search"
            name={search.name}
            defaultValue={search.value}
            placeholder={search.placeholder}
            aria-label={search.placeholder}
            className={inputClass}
          />
          <button
            type="submit"
            className="shrink-0 rounded-md bg-slate-700 px-3 py-2 text-sm font-medium text-white hover:bg-slate-600"
          >
            検索
          </button>
        </div>
      )}
      {filters.map((f) => (
        <label key={f.name} className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-slate-500">{f.label}</span>
          <select
            name={f.name}
            defaultValue={f.value}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className={inputClass}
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
        <Link href={clearHref} className="py-2 text-sm text-slate-600 underline hover:text-slate-900">
          条件をクリア
        </Link>
      )}
    </Form>
  );
}
