import type { ExpenseCategory } from "./types";

/** 入力画面で項目の下に出す、使い分けの目安 */
export const CATEGORY_HINTS: Record<string, string> = {
  外注費: "撮影・編集・デザインの依頼、報酬",
  広告宣伝費: "広告の配信、チラシ、展示会",
  旅費交通費: "電車、ガソリン、高速、駐車場、宿泊",
  通信費: "ネット、電話、月額ツール",
  消耗品費: "小物、備品、10万円未満の機材",
  賃借料: "スタジオ、レンズや機材のレンタル",
  荷造運賃: "サンプルの返送、宅配便",
  会議費: "打ち合わせや撮影中の飲食",
  接待交際費: "取引先との会食、手土産",
  支払手数料: "振込手数料、査定料",
  保険料: "撮影や車の保険",
  新聞図書費: "書籍、雑誌、有料記事",
  研修費: "セミナー、ワークショップ",
  修繕費: "機材やパソコンの修理",
  地代家賃: "事務所の家賃、月極駐車場",
  水道光熱費: "電気、ガス、水道",
  租税公課: "印紙、税金",
  雑費: "ほかに当てはまらないもの",
};

/** 一般的な勘定科目に置き換えた、以前の項目。新しい経費では選べない */
const RETIRED = ["撮影関連", "撮影機材"];

/** 入力画面の選択肢。以前の項目も、その経費に付いているなら残す（選択肢にないと保存時に消えるため） */
export function selectableCategories(categories: ExpenseCategory[], currentId?: string | null) {
  return categories.filter((c) => !RETIRED.includes(c.name) || c.id === currentId);
}

export const UNCATEGORIZED = { id: "none", name: "未分類" };

type Row = {
  amount: number;
  description: string;
  incurred_on: string;
  category: { id: string; name: string } | null;
};

export type Breakdown = { key: string; name: string; amount: number; count: number };

function totalBy<T extends Row>(rows: T[], groupOf: (row: T) => { key: string; name: string }) {
  const groups = new Map<string, Breakdown>();
  for (const row of rows) {
    const { key, name } = groupOf(row);
    const group = groups.get(key) ?? { key, name, amount: 0, count: 0 };
    group.amount += Number(row.amount);
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}

export function categoryOf(row: Row) {
  return row.category ?? UNCATEGORIZED;
}

/** 項目ごとの合計（多い順）。key は項目の ID */
export function totalByCategory(rows: Row[]): Breakdown[] {
  return totalBy(rows, (row) => ({ key: categoryOf(row).id, name: categoryOf(row).name }));
}

function descriptionKey(row: Row) {
  const name = row.description.trim();
  const key = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\(?(\d+[~〜-])?\d+月分\)?|\s/g, "");
  return key || name;
}

/** 内容ごとの合計（多い順）。「Dropbox」と「DropBox 5月分」のような書き方の違いはまとめる */
export function totalByDescription(rows: Row[]): Breakdown[] {
  return totalBy(rows, (row) => ({ key: descriptionKey(row), name: row.description.trim() }));
}

function valuesByMonth(rows: Row[], months: string[], keyOf: (row: Row) => string) {
  const result = new Map<string, number[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const values = result.get(key) ?? months.map(() => 0);
    const i = months.indexOf(row.incurred_on.slice(0, 7));
    if (i >= 0) values[i] += Number(row.amount);
    result.set(key, values);
  }
  return result;
}

/** 項目ごとの月の推移（合計の多い順）。values は months と同じ並び */
export function trendByCategory(rows: Row[], months: string[]) {
  const values = valuesByMonth(rows, months, (row) => categoryOf(row).id);
  return totalByCategory(rows).map((c) => ({ ...c, values: values.get(c.key)! }));
}

/** 内容ごとの月の推移（合計の多い順） */
export function trendByDescription(rows: Row[], months: string[]) {
  const values = valuesByMonth(rows, months, descriptionKey);
  return totalByDescription(rows).map((d) => ({ ...d, values: values.get(d.key)! }));
}
