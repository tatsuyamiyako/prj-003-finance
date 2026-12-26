"use client";

import { useState, type ComponentProps } from "react";
import type { Business, Member, Project } from "@/lib/types";
import { PROJECT_STATUSES, INVOICE_STATUSES, PAYMENT_STATUSES } from "@/lib/types";
import type { ActionState } from "./actions";
import { FormActions, SafeForm } from "../safe-form";
import { SplitMembersField } from "../split-members-field";
import { FormField, FormSection, inputClass } from "../ui";

type Props = {
  businesses: Business[];
  members: Member[];
  project?: Project;
  nextCodeNumber?: string;
  action: (formData: FormData) => Promise<ActionState>;
};

export function ProjectForm({ businesses, members, project, nextCodeNumber, action }: Props) {
  const [exclTax, setExclTax] = useState(project?.revenue_excl_tax ?? 0);
  const [inclTax, setInclTax] = useState(project?.revenue_incl_tax ?? 0);
  return (
    <SafeForm action={action} className="max-w-3xl space-y-5">
      {project && <input type="hidden" name="id" value={project.id} />}

      <FormSection title="基本情報">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="案件コード" required>
            <span className="flex items-center rounded-md border border-slate-300 focus-within:border-slate-900 focus-within:ring-1 focus-within:ring-slate-900">
              <span className="select-none pl-3 text-base text-slate-500 sm:text-sm">PRJ-</span>
              <input
                type="text"
                name="code_number"
                required
                inputMode="numeric"
                pattern="[0-9]+"
                defaultValue={project?.code?.replace(/^PRJ-/, "") ?? nextCodeNumber ?? ""}
                placeholder="001"
                className="w-full rounded-r-md border-0 px-1 py-2 text-base text-slate-900 outline-none sm:text-sm"
              />
            </span>
          </FormField>
          <FormField label="クライアント名" required>
            <input
              type="text"
              name="client_name"
              required
              defaultValue={project?.client_name}
              className={inputClass}
            />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="案件名">
            <input
              type="text"
              name="name"
              defaultValue={project?.name ?? ""}
              placeholder="LP制作 / SNS運用 等"
              className={inputClass}
            />
          </FormField>
          <FormField label="事業">
            <select
              name="business_id"
              defaultValue={project?.business_id ?? ""}
              className={inputClass}
            >
              <option value="">選択なし</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField label="案件概要">
          <textarea
            name="summary"
            defaultValue={project?.summary ?? ""}
            rows={2}
            className={inputClass}
          />
        </FormField>
      </FormSection>

      <FormSection title="金額と時期">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="売上（税抜）" hint="税込と自動で連動します">
            <YenInput
              name="revenue_excl_tax"
              value={exclTax || ""}
              onChange={(e) => {
                const v = Number(e.target.value) || 0;
                setExclTax(v);
                setInclTax(Math.round(v * 1.1));
              }}
            />
          </FormField>
          <FormField label="売上（税込）">
            <YenInput
              name="revenue_incl_tax"
              value={inclTax || ""}
              onChange={(e) => {
                const v = Number(e.target.value) || 0;
                setInclTax(v);
                setExclTax(Math.round(v / 1.1));
              }}
            />
          </FormField>
          <FormField label="最終売上">
            <YenInput name="final_revenue" defaultValue={project?.final_revenue || ""} />
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="売上月">
            <input
              type="month"
              name="revenue_month"
              defaultValue={project?.revenue_month?.slice(0, 7) ?? ""}
              className={inputClass}
            />
          </FormField>
          <FormField label="入金月">
            <input
              type="month"
              name="payment_month"
              defaultValue={project?.payment_month?.slice(0, 7) ?? ""}
              className={inputClass}
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="進み具合">
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="ステータス" name="status" options={PROJECT_STATUSES} defaultValue={project?.status ?? "won"} />
          <SelectField label="請求書" name="invoice_status" options={INVOICE_STATUSES} defaultValue={project?.invoice_status ?? "not_sent"} />
          <SelectField label="着金" name="payment_status" options={PAYMENT_STATUSES} defaultValue={project?.payment_status ?? "unpaid"} />
        </div>
        <FormField label="ネクストアクション" hint="案件一覧にも表示されます">
          <input
            type="text"
            name="next_action"
            defaultValue={project?.next_action ?? ""}
            className={inputClass}
          />
        </FormField>
      </FormSection>

      <FormSection title="分配・メモ">
        <SplitMembersField members={members} selected={project?.split_member_ids} />
        <FormField label="備考">
          <textarea
            name="notes"
            defaultValue={project?.notes ?? ""}
            rows={2}
            className={inputClass}
          />
        </FormField>
      </FormSection>

      <FormActions label={project ? "更新する" : "登録する"} cancelHref="/projects" />
    </SafeForm>
  );
}

function YenInput(props: ComponentProps<"input">) {
  return (
    <input
      type="number"
      inputMode="numeric"
      placeholder="0"
      // 入力欄の上でスクロールしたときに金額が変わるのを防ぐ
      onWheel={(e) => e.currentTarget.blur()}
      className={inputClass}
      {...props}
    />
  );
}

function SelectField({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: readonly { value: string; label: string }[];
  defaultValue: string;
}) {
  return (
    <FormField label={label}>
      <select name={name} defaultValue={defaultValue} className={inputClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FormField>
  );
}
