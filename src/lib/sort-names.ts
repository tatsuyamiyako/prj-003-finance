const collator = new Intl.Collator("ja", { numeric: true });

// 日本語の並べ替えでは漢字がかなの後ろに固まる。常用の漢字（JIS 第一水準）は代表的な読みの順に
// 並んでいるため、読みの最初の1文字を「その読みで始まる最初の漢字」との前後で見分ける
const KANA = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわ";
const FIRST_KANJI = "亜以右荏於下企九卦乎些仕笥世噌他値津亭兎奈二濡禰乃巴匪不丙保摩味務冥摸也愉予羅利瑠令呂倭";
const LAST_KANJI = "腕";

// A から Z の読み。「SNS」は「えすえぬえす」として並べる
const LETTERS =
  "えー びー しー でぃー いー えふ じー えいち あい じぇー けー える えむ えぬ おー ぴー きゅー あーる えす てぃー ゆー ぶい だぶりゅー えっくす わい ぜっと".split(" ");

function roughReading(name: string): string {
  const spelled = name
    .normalize("NFKC")
    .replace(/(?<![A-Za-z])[A-Z]+(?![A-Za-z])/g, (word) =>
      [...word].map((c) => LETTERS[c.charCodeAt(0) - 65]).join(""),
    );
  return spelled.replace(/\p{Script=Han}/gu, (c) => {
    if (collator.compare(c, LAST_KANJI) > 0) return c;
    const i = [...FIRST_KANJI].findLastIndex((first) => collator.compare(first, c) <= 0);
    return KANA[i] ?? c;
  });
}

/**
 * あいうえお順に並べた新しい配列を返す。大文字の略語は1文字ずつの読みで並べ、
 * それ以外の英単語はかなの前に置く。漢字の読みは目安（主に音読み）
 */
export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      collator.compare(roughReading(a.name), roughReading(b.name)) ||
      collator.compare(a.name, b.name),
  );
}
