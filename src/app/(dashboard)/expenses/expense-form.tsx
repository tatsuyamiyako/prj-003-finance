"use client";

import { useState } from "react";
import type { Expense, ExpenseCategory, Member, Project } from "@/lib/types";
import { clientLabel } from "@/lib/types";
import { CATEGORY_HINTS, selectableCategories } from "@/lib/expense-categories";
import { isMemberOn } from "@/lib/members";
import { CalendarDays, ShoppingBag, Users } from "lucide-react";
import { todayInJapan } from "@/lib/project-views";
import { FormActions, SafeForm } from "../safe-form";
import { SplitMembersField } from "../split-members-field";
import { CategoryIcon } from "../category-icon";
import { Avatar, ChoiceField, FormField, FormSection, inputClass } from "../ui";

type Props = {
  projects: Pick<Project, "id" | "code" | "client_name" | "name">[];
  categories: ExpenseCategory[];
  members: Member[];
  expense?: Expense;
  action: (formData: FormData) => Promise<void>;
};

export function ExpenseForm({ projects, categories, members, expense, action }: Props) {
  const [recurring, setRecurring] = useState(false);
  const [projectId, setProjectId] = useState(expense ? (expense.project_id ?? "__common__") : "");
  const isEdit = !!expense;
  const today = todayInJapan();
  // 離脱したメンバーも、登録済みの立替者なら残す（選択肢にないと保存時に消えるため）
  const payers = members.filter((m) => isMemberOn(m, today) || m.id === expense?.paid_by_member_id);

  return (
    <SafeForm action={action} className="max-w-3xl space-y-5">
      {expense && <input type="hidden" name="id" value={expense.id} />}

      <FormSection title="いつ・いくら" icon={CalendarDays}>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <ChoiceField
            label="種別"
            name="is_fixed"
            options={[
              { value: "false", label: "変動費" },
              { value: "true", label: "固定費" },
            ]}
            defaultValue={String(expense?.is_fixed ?? false)}
          />
          {!isEdit && (
            <label className="flex min-h-10 items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="h-4 w-4 accent-brand-600"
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
                defaultValue={expense?.incurred_on ?? today}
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

      <FormSection title="何に使ったか" icon={ShoppingBag}>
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
        <FormField label="案件" required hint="案件に紐づかない費用は「全社共通」を選びます">
          <select
            name="project_id"
            required
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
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
        {projectId && projectId !== "__common__" && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 px-3 py-3 has-checked:border-brand-600 has-checked:bg-brand-50">
            <input
              type="checkbox"
              name="is_billable"
              value="true"
              defaultChecked={expense?.is_billable ?? false}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            <span className="text-sm">
              <span className="block font-medium text-slate-900">お客さんに実費で請求する</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                この案件の請求書を開くと、品目に「内容」と金額が自動で入ります。利益の計算では経費に数えません
              </span>
            </span>
          </label>
        )}
        <ChoiceField
          label="項目"
          name="category_id"
          options={[
            ...selectableCategories(categories, expense?.category_id).map((c) => ({
              value: c.id,
              label: c.name,
              hint: CATEGORY_HINTS[c.name],
              mark: <CategoryIcon name={c.name} small />,
            })),
            { value: "", label: "未分類" },
          ]}
          defaultValue={expense?.category_id ?? ""}
        />
      </FormSection>

      <FormSection title="立替・メモ" icon={Users}>
        <ChoiceField
          label="立替者"
          name="paid_by_member_id"
          options={[
            ...payers.map((m) => ({
              value: m.id,
              label: m.name,
              mark: <Avatar name={m.name} round />,
            })),
            { value: "", label: "選択なし" },
          ]}
          defaultValue={expense?.paid_by_member_id ?? ""}
        />
        <SplitMembersField
          members={members}
          selected={expense?.split_member_ids}
          recordDate={expense?.incurred_on}
        />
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
