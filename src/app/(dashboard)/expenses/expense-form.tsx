"use client";

import { useState } from "react";
import type { Expense, ExpenseCategory, Member, Project } from "@/lib/types";
import { clientLabel } from "@/lib/types";
import { todayInJapan } from "@/lib/project-views";
import { FormActions, SafeForm } from "../safe-form";
import { SplitMembersField } from "../split-members-field";
import { FormField, FormSection, inputClass } from "../ui";

type Props = {
  projects: Pick<Project, "id" | "code" | "client_name" | "name">[];
  categories: ExpenseCategory[];
  members: Member[];
  expense?: Expense;
  action: (formData: FormData) => Promise<void>;
};

export function ExpenseForm({ projects, categories, members, expense, action }: Props) {
  const [recurring, setRecurring] = useState(false);
  const isEdit = !!expense;
  // 無効になったメンバーも、登録済みの立替者なら残す（選択肢にないと保存時に消えるため）
  const payers = members.filter((m) => m.is_active || m.id === expense?.paid_by_member_id);

  return (
    <SafeForm action={action} className="max-w-3xl space-y-5">
      {expense && <input type="hidden" name="id" value={expense.id} />}

      <FormSection title="いつ・いくら">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              name="is_fixed"
              value="true"
              defaultChecked={expense?.is_fixed ?? false}
              className="h-4 w-4"
            />
            固定費
          </label>
          {!isEdit && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="h-4 w-4"
              />
              毎月分をまとめて登録
            </label>
          )}
        </div>

        <div className={`grid gap-4 ${recurring ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {recurring ? (
            <>
              <FormField label="開始月" required>
                <input type="month" name="month_from" required className={inputClass} />
              </FormField>
              <FormField label="終了月" required>
                <input type="month" name="month_to" required className={inputClass} />
              </FormField>
            </>
          ) : (
            <FormField label="日付" required>
              <input
                type="date"
                name="incurred_on"
                required
                defaultValue={expense?.incurred_on ?? todayInJapan()}
                className={inputClass}
              />
            </FormField>
          )}
          <FormField label={recurring ? "月額（円）" : "金額（円）"} required>
            <input
              type="number"
              inputMode="numeric"
              name="amount"
              required
              min={0}
              defaultValue={expense?.amount ?? ""}
              placeholder="10000"
              // 入力欄の上でスクロールしたときに金額が変わるのを防ぐ
              onWheel={(e) => e.currentTarget.blur()}
              className={inputClass}
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="何に使ったか">
        <FormField label="内容" required>
          <input
            type="text"
            name="description"
            required
            defaultValue={expense?.description ?? ""}
            placeholder="Claude Pro / Canva Pro 等"
            className={inputClass}
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="案件" required hint="案件に紐づかない費用は「全社共通」を選びます">
            <select
              name="project_id"
              required
              defaultValue={expense ? (expense.project_id ?? "__common__") : ""}
              className={inputClass}
            >
              <option value="" disabled>
                選択してください
              </option>
              <option value="__common__">全社共通</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {clientLabel(p.client_name)}
                  {p.name ? ` / ${p.name}` : ""}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="カテゴリ">
            <select
              name="category_id"
              defaultValue={expense?.category_id ?? ""}
              className={inputClass}
            >
              <option value="">未分類</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </FormSection>

      <FormSection title="立替・メモ">
        <FormField label="立替者">
          <select
            name="paid_by_member_id"
            defaultValue={expense?.paid_by_member_id ?? ""}
            className={inputClass}
          >
            <option value="">選択なし</option>
            {payers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </FormField>
        <SplitMembersField members={members} selected={expense?.split_member_ids} />
        <FormField label="備考">
          <textarea
            name="notes"
            defaultValue={expense?.notes ?? ""}
            rows={2}
            className={inputClass}
          />
        </FormField>
      </FormSection>

      <FormActions
        label={isEdit ? "更新する" : recurring ? "まとめて登録する" : "登録する"}
        cancelHref="/expenses"
      />
    </SafeForm>
  );
}
