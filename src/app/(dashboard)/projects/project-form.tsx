"use client";

import { useEffect, useState, type ComponentProps } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Business, Member, Project } from "@/lib/types";
import { PROJECT_STATUSES, INVOICE_STATUSES, PAYMENT_STATUSES, STATUS_COLORS } from "@/lib/types";
import { Coins, FileText, Flag, Users } from "lucide-react";
import type { ActionState } from "./actions";
import { FormActions, SafeForm } from "../safe-form";
import { SplitMembersField } from "../split-members-field";
import { ChoiceField, FormField, FormSection, inputClass } from "../ui";

type Props = {
  businesses: Business[];
  members: Member[];
  project?: Project;
  nextCodeNumber?: string;
  action: (formData: FormData) => Promise<ActionState>;
};

// 仕事が進む順に並べ、失注は最後に置く
const STATUS_OPTIONS = [...PROJECT_STATUSES.slice(1), PROJECT_STATUSES[0]].map((s) => ({
  ...s,
  mark: <span className={`h-2.5 w-2.5 rounded-full ${STATUS_COLORS[s.value].dot}`} />,
}));

export function ProjectForm({ businesses, members, project, nextCodeNumber, action }: Props) {
  const [exclTax, setExclTax] = useState(project?.revenue_excl_tax ?? 0);
  const [inclTax, setInclTax] = useState(project?.revenue_incl_tax ?? 0);
  const [businessId, setBusinessId] = useState(project?.business_id ?? "");

  // 別のタブで事業種別を追加して戻ってきたら、書きかけの内容を残したまま選択肢だけ新しくする
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);

  return (
    <SafeForm action={action} className="max-w-3xl space-y-5">
      {project && <input type="hidden" name="id" value={project.id} />}

      <FormSection title="基本情報" icon={FileText}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="案件コード" required>
            <span className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-200">
              <span className="select-none pl-3 text-base text-slate-500 sm:text-sm">PRJ-</span>
              <input
                type="text"
                name="code_number"
                required
                inputMode="numeric"
                pattern="[0-9]+"
                defaultValue={project?.code?.replace(/^PRJ-/, "") ?? nextCodeNumber ?? ""}
                placeholder="001"
                className="w-full rounded-r-lg border-0 bg-transparent px-1 py-2.5 text-base text-slate-900 outline-none sm:text-sm"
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
          <div>
            <FormField label="事業種別">
              <select
                name="business_id"
                value={businessId}
                onChange={(e) => setBusinessId(e.target.value)}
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
            <Link
              href="/businesses"
              target="_blank"
              className="mt-1 inline-block text-xs text-brand-600 hover:underline"
            >
              事業種別を追加・変更する（別のタブで開きます）
            </Link>
          </div>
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

      <FormSection title="金額と時期" icon={Coins}>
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

      <FormSection title="進み具合" icon={Flag}>
        <ChoiceField
          label="ステータス"
          name="status"
          options={STATUS_OPTIONS}
          defaultValue={project?.status ?? "won"}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <ChoiceField
            label="請求書"
            name="invoice_status"
            options={INVOICE_STATUSES}
            defaultValue={project?.invoice_status ?? "not_sent"}
          />
          <ChoiceField
            label="着金"
            name="payment_status"
            options={PAYMENT_STATUSES}
            defaultValue={project?.payment_status ?? "unpaid"}
          />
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

      <FormSection title="分配・メモ" icon={Users}>
        <SplitMembersField
          members={members}
          selected={project?.split_member_ids}
          recordDate={project?.payment_month}
        />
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
