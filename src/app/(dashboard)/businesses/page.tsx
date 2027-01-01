import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { sortByName } from "@/lib/sort-names";
import type { Business } from "@/lib/types";
import { SafeForm, SubmitButton } from "../safe-form";
import { PageHeader, cardClass, inputClass, secondaryButtonClass } from "../ui";
import { saveBusiness } from "./actions";

export default async function BusinessesPage() {
  const supabase = await createClient();
  const [{ data }, { data: projects }] = await Promise.all([
    supabase.from("businesses").select("*"),
    supabase.from("projects").select("business_id"),
  ]);
  const businesses = sortByName((data ?? []) as Business[]);

  return (
    <div className="max-w-3xl">
      <Link
        href="/projects"
        className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline"
      >
        <ChevronLeft size={16} />
        案件管理
      </Link>
      <PageHeader
        title="事業種別"
        description="ここに登録した事業種別を、案件の登録・編集画面で選べます。"
      />

      <section aria-label="事業種別を追加" className={`${cardClass} mt-5 p-5 sm:p-6`}>
        <h2 className="mb-3 text-base font-bold text-slate-900">新しく追加する</h2>
        {/* 追加できたら key が変わり、入力欄が空に戻る */}
        <SafeForm key={businesses.length} action={saveBusiness} className="space-y-3">
          <div className="flex gap-3">
            <input
              type="text"
              name="name"
              required
              aria-label="新しい事業種別の名前"
              placeholder="例：動画編集"
              className={inputClass}
            />
            <SubmitButton label="追加する" />
          </div>
        </SafeForm>
      </section>

      <section aria-label="登録済みの事業種別" className={`${cardClass} mt-5 p-5 sm:p-6`}>
        <h2 className="text-base font-bold text-slate-900">登録済み（{businesses.length}件）</h2>
        <p className="mt-1 text-xs text-slate-500">
          名前を変えると、その事業種別を付けた案件の表示もすべて変わります。
        </p>
        <ul className="mt-2 divide-y divide-slate-100">
          {businesses.map((b) => (
            <li key={b.id} className="py-3">
              <SafeForm key={b.name} action={saveBusiness} className="space-y-3">
                <input type="hidden" name="id" value={b.id} />
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    name="name"
                    required
                    defaultValue={b.name}
                    aria-label={`「${b.name}」の名前`}
                    className={inputClass}
                  />
                  <span className="w-16 shrink-0 text-right text-xs tabular-nums text-slate-600">
                    案件{(projects ?? []).filter((p) => p.business_id === b.id).length}件
                  </span>
                  <SubmitButton label="変更" className={secondaryButtonClass} onlyWhenDirty />
                </div>
              </SafeForm>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
