export type Transfer = { from: string; to: string; amount: number };

/** 差額（+ は受け取る側、- は支払う側）から、誰が誰にいくら払えばよいかを求める */
export function calcTransfers(balances: { name: string; balance: number }[]): Transfer[] {
  const payers = balances.filter((b) => b.balance < 0).map((b) => ({ ...b, left: -b.balance }));
  const receivers = balances.filter((b) => b.balance > 0).map((b) => ({ ...b, left: b.balance }));
  payers.sort((a, b) => b.left - a.left);
  receivers.sort((a, b) => b.left - a.left);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < payers.length && j < receivers.length) {
    const amount = Math.min(payers[i].left, receivers[j].left);
    if (amount > 0) transfers.push({ from: payers[i].name, to: receivers[j].name, amount });
    payers[i].left -= amount;
    receivers[j].left -= amount;
    if (payers[i].left === 0) i++;
    if (receivers[j]?.left === 0) j++;
  }
  return transfers;
}
