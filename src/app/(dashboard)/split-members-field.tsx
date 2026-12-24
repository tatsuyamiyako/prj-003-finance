"use client";

import { useState } from "react";
import type { Member } from "@/lib/types";

/** 割り勘対象の選択。無効になったメンバーも、登録済みなら選択肢に残して保存時に消えないようにする */
export function SplitMembersField({
  members,
  selected,
}: {
  members: Member[];
  selected: string[] | null | undefined;
}) {
  const options = members.filter(
    (m) => (m.is_settlement_participant && m.is_active) || selected?.includes(m.id),
  );
  const allIds = options
    .filter((m) => m.is_settlement_participant && m.is_active)
    .map((m) => m.id);
  const [splitIds, setSplitIds] = useState<string[]>(selected ?? allIds);
  const allSelected = allIds.every((id) => splitIds.includes(id));

  return (
    <fieldset>
      <legend className="text-sm font-medium text-slate-700">割り勘対象</legend>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-3">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => setSplitIds(allSelected ? [] : [...new Set([...splitIds, ...allIds])])}
            className="h-4 w-4"
          />
          全員
        </label>
        {options.map((m) => (
          <label key={m.id} className="flex items-center gap-2 text-sm text-slate-700">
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
              className="h-4 w-4"
            />
            {m.name}
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">誰も選ばない場合は、全員で割ります。</p>
    </fieldset>
  );
}
