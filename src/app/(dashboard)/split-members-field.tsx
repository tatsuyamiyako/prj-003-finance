"use client";

import { useState } from "react";
import { isMemberOn } from "@/lib/members";
import type { Member } from "@/lib/types";
import { todayInJapan } from "@/lib/project-views";
import { Avatar } from "./ui";

/**
 * 割り勘対象の選択。選択肢は今日在籍しているメンバー。
 * 離脱したメンバーも、登録済みの内容に含まれていれば残す（選択肢にないと保存時に消えるため）
 */
export function SplitMembersField({
  members,
  selected,
  recordDate,
}: {
  members: Member[];
  /** 登録済みの割り勘対象。null は「全員」 */
  selected: string[] | null | undefined;
  /** 登録済みデータの日付。「全員」をその日に在籍していた人として扱う。新規登録では省略 */
  recordDate?: string | null;
}) {
  const today = todayInJapan();
  const participants = members.filter((m) => m.is_settlement_participant);
  const initialIds =
    selected ??
    participants.filter((m) => isMemberOn(m, recordDate ?? today)).map((m) => m.id);
  const options = members.filter(
    (m) => (m.is_settlement_participant && isMemberOn(m, today)) || initialIds.includes(m.id),
  );
  const allIds = options.map((m) => m.id);
  const [splitIds, setSplitIds] = useState<string[]>(initialIds);
  const allSelected = allIds.every((id) => splitIds.includes(id));

  const chip =
    "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50 has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:font-bold has-checked:text-brand-700";

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">割り勘対象</legend>
      <div className="flex flex-wrap gap-2">
        <label className={chip}>
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => setSplitIds(allSelected ? [] : allIds)}
            className="h-4 w-4 accent-brand-600"
          />
          全員
        </label>
        {options.map((m) => (
          <label key={m.id} className={chip}>
            <input
              type="checkbox"
              name="split_member_ids"
              value={m.id}
              checked={splitIds.includes(m.id)}
              onChange={(e) =>
                setSplitIds((prev) =>
                  e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id),
                )
              }
              className="h-4 w-4 accent-brand-600"
            />
            <Avatar name={m.name} round />
            {m.name}
          </label>
        ))}
      </div>
      {/* 空のまま保存すると、集計側で離脱した人も含む「全員」として扱われるため、名前で送る */}
      {splitIds.length === 0 &&
        allIds.map((id) => <input key={id} type="hidden" name="split_member_ids" value={id} />)}
      <p className="mt-1.5 text-xs text-slate-500">誰も選ばない場合は、全員で割ります。</p>
    </fieldset>
  );
}
