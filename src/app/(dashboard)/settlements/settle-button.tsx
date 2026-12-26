"use client";

import { toggleSettlement } from "./actions";
import { SafeForm } from "../safe-form";

export function SettleButton({
  month,
  memberId,
  memberName,
  balance,
  isSettled,
}: {
  month: string;
  memberId: string;
  memberName: string;
  balance: number;
  isSettled: boolean;
}) {
  return (
    <SafeForm action={toggleSettlement} className="inline">
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="member_id" value={memberId} />
      <input type="hidden" name="is_settled" value={String(isSettled)} />
      <input type="hidden" name="balance" value={String(balance)} />
      <button
        type="submit"
        // 未精算に戻すと、精算の記録（日時と金額）が消えるため確認する
        onClick={(e) => {
          if (isSettled && !confirm(`${memberName}さんを未精算に戻しますか？ 精算の記録は消えます。`)) {
            e.preventDefault();
          }
        }}
        className={
          isSettled
            ? "whitespace-nowrap text-xs text-slate-600 underline hover:text-slate-900"
            : "whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        }
      >
        {isSettled ? "未精算に戻す" : "精算済みにする"}
      </button>
    </SafeForm>
  );
}
