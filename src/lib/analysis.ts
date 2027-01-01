import type { ProjectProfit } from "./types";

export type Totals = {
  revenue: number;
  cost: number;
  /** 売上か経費のどちらかが入っている案件の数 */
  projects: number;
  /** そのうち、経費が1件以上紐付いている案件の数 */
  withCost: number;
};

export function summarize(rows: ProjectProfit[]): Totals {
  const used = rows.filter((p) => Number(p.revenue_excl_tax) > 0 || Number(p.cost) > 0);
  return {
    revenue: used.reduce((s, p) => s + Number(p.revenue_excl_tax), 0),
    cost: used.reduce((s, p) => s + Number(p.cost), 0),
    projects: used.length,
    withCost: used.filter((p) => Number(p.cost) > 0).length,
  };
}

/** 利益率。経費が1件もないと必ず100%になり比べられないため、null を返す */
export function marginOf({ revenue, cost, withCost }: Totals): number | null {
  return revenue > 0 && withCost > 0 ? (revenue - cost) / revenue : null;
}

/**
 * 案件を利益率で並べる。経費が紐付いていない案件は順位に入れない。
 * 件数が少ないときは、同じ案件が両方に出ないよう半分ずつに分ける
 */
export function rankByMargin(rows: ProjectProfit[], limit = 5) {
  const ranked = rows
    .filter((p) => Number(p.revenue_excl_tax) > 0 && Number(p.cost) > 0)
    .sort((a, b) => Number(a.gross_margin) - Number(b.gross_margin));
  const low = ranked.slice(0, Math.min(limit, Math.ceil(ranked.length / 2)));
  const high = ranked.slice(low.length).reverse().slice(0, limit);
  return { ranked, low, high };
}

/** 表記ゆれ（ひらがな・カタカナ、髙と高、全角・半角、空白、敬称、会社の種類）をならした名前 */
function clientKey(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/髙/g, "高")
    .replace(/﨑/g, "崎")
    .replace(/株式会社|有限会社|合同会社|\(株\)|\(有\)|\(同\)|\s/g, "")
    .replace(/様$/, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** この文字数以上の名前が、別の名前の先頭と一致したら同じ顧客とみなす（「〇〇」と「〇〇商店」） */
const PREFIX_MIN = 4;

/** 受注回数（min 回以上）による顧客の区分。多い順に並べ、最初に当てはまったものにする */
export const CLIENT_TIERS = [
  { value: "loyal", label: "ロイヤル", rule: "受注5回以上", min: 5, color: "bg-sales" },
  { value: "regular", label: "準ロイヤル", rule: "受注3〜4回", min: 3, color: "bg-tier-regular" },
  { value: "repeat", label: "リピート", rule: "受注2回", min: 2, color: "bg-tier-repeat" },
  { value: "new", label: "新規", rule: "受注1回", min: 1, color: "bg-cost" },
] as const;

export type ClientTier = (typeof CLIENT_TIERS)[number]["value"];

export type ClientSummary = {
  name: string;
  /** 同じ顧客としてまとめた、登録どおりの名前 */
  names: string[];
  tier: ClientTier;
  /** 全期間の受注回数（失注と、売上が0円の案件は数えない） */
  orders: number;
  /** 表示中の期間だけの集計 */
  totals: Totals;
};

/**
 * 顧客ごとに集計する。区分は全期間の受注回数で決め、金額は期間内の案件だけを足す。
 * 期間内に売上のない顧客は含めない
 */
export function summarizeClients(
  all: ProjectProfit[],
  inPeriod: (p: ProjectProfit) => boolean,
): ClientSummary[] {
  const keys = [...new Set(all.map((p) => clientKey(p.client_name)))].sort(
    (a, b) => a.length - b.length,
  );
  const groups = new Map<string, ProjectProfit[]>();
  const rootOf = (key: string) =>
    keys.find((k) => k === key || (k.length >= PREFIX_MIN && key.startsWith(k)))!;
  for (const p of all) {
    const root = rootOf(clientKey(p.client_name));
    groups.set(root, [...(groups.get(root) ?? []), p]);
  }

  return [...groups.values()]
    .map((rows) => {
      const uses = new Map<string, number>();
      for (const p of rows) uses.set(p.client_name, (uses.get(p.client_name) ?? 0) + 1);
      const names = [...uses].sort((a, b) => b[1] - a[1]).map(([name]) => name);
      const orders = rows.filter((p) => Number(p.revenue_excl_tax) > 0).length;
      const tier = CLIENT_TIERS.find((t) => orders >= t.min)?.value ?? "new";
      return { name: names[0], names, tier, orders, totals: summarize(rows.filter(inPeriod)) };
    })
    .filter((c) => c.totals.revenue > 0)
    .sort((a, b) => b.totals.revenue - a.totals.revenue);
}

/** 事業ごとの集計（売上の多い順）。事業を選んでいない案件は name が null の1行にまとめ、最後に置く */
export function summarizeBusinesses(rows: ProjectProfit[]) {
  return [...new Set(rows.map((p) => p.business_name))]
    .map((name) => ({ name, totals: summarize(rows.filter((p) => p.business_name === name)) }))
    .filter((b) => b.totals.projects > 0)
    .sort(
      (a, b) =>
        Number(a.name === null) - Number(b.name === null) || b.totals.revenue - a.totals.revenue,
    );
}
