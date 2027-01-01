import type { Member } from "./types";

/**
 * 離脱したメンバーと、対象外になる最初の日。
 * DB の is_active を false にすると、過去の月の精算額や売上配分まで変わってしまう。
 * そのためデータは触らず、画面側でこの日以降だけ選択肢と表示から外す。
 */
const LEFT_ON: Record<string, string> = {
  "f7a9b430-c67b-4752-89b6-f01318b6ca08": "2027-01-01",
};

/** その日（YYYY-MM-DD）に在籍しているか */
export function isMemberOn(member: Pick<Member, "id" | "is_active">, date: string) {
  const leftOn = LEFT_ON[member.id];
  return member.is_active && (!leftOn || date < leftOn);
}

/** 離脱後の月かどうか。month は月初の日付 */
export function hasLeftBy(memberId: string, month: string) {
  const leftOn = LEFT_ON[memberId];
  return !!leftOn && month >= leftOn;
}
