/**
 * 財務管理アプリの控え（Google スプレッドシートに紐づく Apps Script）
 *
 * 1時間ごとに Supabase から全データを読み取り、次の3つを残す。読み取り専用で、アプリ側のデータは変更しない。
 *   1. 各表のシート      … 最新の内容（毎回上書き）
 *   2. 「変更履歴」シート … 追加・変更・削除の前後の内容（追記のみ）
 *   3. Drive の JSON     … 内容が変わったときだけ、その時点の全データを新しいファイルで保存
 *
 * 設定と復元の手順は、リポジトリの docs/backup.md を参照。
 */

// 列の種類ごとの表示形式と標準の幅
const TYPES = {
  text: { width: 160 },
  long: { width: 260 },
  yen: { width: 110, format: '¥#,##0;[Red]-¥#,##0' },
  month: { width: 80, align: 'center' },
  date: { width: 95, align: 'center' },
  datetime: { width: 135, align: 'center' },
  choice: { width: 95, align: 'center' },
  number: { width: 70 },
};

const PROJECT_STATUS = {
  lost: '0. 失注', won: '2. 受注', in_progress: '3. 進行中', delivered: '4. 納品完了', paid: '5. 入金済み',
};

const projectName_ = (r) => [r.code, r.client_name, r.name].filter(Boolean).join(' / ');
const name_ = (r) => r.name;

/**
 * 各シートの見せ方。columns は [列名, 見出し, 種類, 追加設定] を表示順に並べる。
 * 追加設定: labels = 値の言い換え、ref = 参照先の表（ID の代わりに名前を出す）、empty = 空のときの表示、width = 幅
 * DB に列が増えたときは、ここに書かなくても元の列名のまま右側に自動で追加される。
 */
const TABLES = {
  projects: {
    sheet: '案件',
    about: '案件ごとの売上・請求・入金の状況',
    title: projectName_,
    sort: (a, b) => String(b.code).localeCompare(String(a.code), 'ja', { numeric: true }),
    columns: [
      ['code', '案件コード', 'text', { width: 90 }],
      ['client_name', 'クライアント', 'text', { width: 180 }],
      ['name', '案件名', 'text', { width: 200 }],
      ['status', 'ステータス', 'choice', { labels: PROJECT_STATUS, width: 110 }],
      ['revenue_excl_tax', '売上（税抜）', 'yen'],
      ['revenue_incl_tax', '売上（税込）', 'yen'],
      ['final_revenue', '最終売上', 'yen'],
      ['revenue_month', '売上月', 'month'],
      ['payment_month', '入金月', 'month'],
      ['invoice_status', '請求書', 'choice', { labels: { not_sent: '未送付', sent: '送付済' } }],
      ['payment_status', '着金', 'choice', { labels: { unpaid: '未', paid: '済' }, width: 70 }],
      ['is_split_done', '売上分配', 'choice', { labels: { true: '済', false: '未' }, width: 80 }],
      ['business_id', '事業', 'text', { ref: 'businesses', width: 130 }],
      ['split_member_ids', '割り勘対象', 'text', { ref: 'members', empty: '全員' }],
      ['next_action', 'ネクストアクション', 'long'],
      ['summary', '案件概要', 'long'],
      ['notes', '備考', 'long'],
      ['needs_review', '要確認', 'choice', { labels: { true: '要確認', false: '' }, width: 80 }],
    ],
    highlights: [
      { column: 'status', value: '0. 失注', color: '#9aa0a6', wholeRow: true },
      { column: 'payment_status', value: '未', background: '#fce8b2' },
      { column: 'payment_status', value: '済', background: '#d9ead3' },
      { column: 'invoice_status', value: '未送付', background: '#fce8b2' },
      { column: 'invoice_status', value: '送付済', background: '#d9ead3' },
    ],
  },
  expenses: {
    sheet: '経費',
    about: '経費の明細（新しい日付が上）',
    title: (r) => `${r.incurred_on} ${r.description}`,
    sort: (a, b) => String(b.incurred_on).localeCompare(String(a.incurred_on)),
    columns: [
      ['incurred_on', '日付', 'date'],
      ['description', '内容', 'long'],
      ['amount', '金額', 'yen'],
      ['category_id', 'カテゴリ', 'text', { ref: 'expense_categories', width: 110, empty: '未分類' }],
      ['is_fixed', '固定費／変動費', 'choice', { labels: { true: '固定費', false: '変動費' }, width: 130 }],
      ['project_id', '案件', 'text', { ref: 'projects', width: 260, empty: '全社共通' }],
      ['paid_by_member_id', '立替者', 'text', { ref: 'members', width: 90 }],
      ['split_member_ids', '割り勘対象', 'text', { ref: 'members', empty: '全員' }],
      ['notes', '備考', 'long'],
      ['needs_review', '要確認', 'choice', { labels: { true: '要確認', false: '' }, width: 80 }],
    ],
  },
  settlements: {
    sheet: '立替精算',
    about: '精算済みにした記録',
    title: (r, name) => `${String(r.period_month).slice(0, 7)} ${name('members', r.member_id)}`,
    sort: (a, b) => String(b.period_month).localeCompare(String(a.period_month)),
    columns: [
      ['period_month', '対象月', 'month'],
      ['member_id', 'メンバー', 'text', { ref: 'members', width: 110 }],
      ['settled_amount', '精算額', 'yen'],
      ['settled_at', '精算日時', 'datetime'],
      ['notes', '備考', 'long'],
    ],
  },
  members: {
    sheet: 'メンバー',
    about: 'メンバーの一覧',
    title: name_,
    columns: [
      ['name', '名前', 'text', { width: 120 }],
      ['email', 'メール', 'text', { width: 220 }],
      ['is_settlement_participant', '精算の対象', 'choice', { labels: { true: '対象', false: '対象外' } }],
      ['is_active', '在籍', 'choice', { labels: { true: '在籍', false: '外れた' } }],
      ['auth_user_id', 'ログイン用ID', 'text'],
    ],
  },
  businesses: {
    sheet: '事業',
    about: '案件に付ける事業の区分',
    title: name_,
    sort: (a, b) => a.sort_order - b.sort_order,
    columns: [['name', '事業', 'text'], ['sort_order', '表示順', 'number']],
  },
  expense_categories: {
    sheet: '経費カテゴリ',
    about: '経費に付けるカテゴリ',
    title: name_,
    sort: (a, b) => a.sort_order - b.sort_order,
    columns: [['name', 'カテゴリ', 'text'], ['sort_order', '表示順', 'number']],
  },
  schedules: {
    sheet: 'スケジュール',
    about: 'アプリでは使わなくなった機能の過去データ',
    hidden: true,
    title: (r) => r.title,
    columns: [['title', 'タイトル', 'long'], ['project_id', '案件', 'long', { ref: 'projects' }]],
  },
  schedule_items: {
    sheet: 'スケジュール項目',
    about: 'アプリでは使わなくなった機能の過去データ',
    hidden: true,
    title: (r) => r.title,
    columns: [
      ['schedule_id', 'スケジュール', 'long', { ref: 'schedules' }],
      ['title', '項目', 'long'],
      ['side', '担当側', 'choice', { labels: { bruscape: 'BRÜSCAPE', client: 'お客様' } }],
      ['start_date', '開始日', 'date'],
      ['due_date', '期日', 'date'],
      ['is_done', '状態', 'choice', { labels: { true: '完了', false: '未完了' } }],
      ['assignee_ids', '担当', 'text', { ref: 'members' }],
    ],
  },
  tasks: {
    sheet: 'タスク（未使用）',
    about: 'アプリでは使わなくなった機能の過去データ',
    hidden: true,
    title: (r) => r.title,
    columns: [
      ['title', 'タスク', 'long'],
      ['status', '状態', 'choice', { labels: { todo: '未着手', in_progress: '進行中', done: '完了' } }],
      ['priority', '優先度', 'choice', { labels: { low: '低', medium: '中', high: '高' } }],
      ['due_date', '期日', 'date'],
      ['assigned_to', '担当', 'text', { ref: 'members', width: 90 }],
      ['project_id', '案件', 'long', { ref: 'projects' }],
      ['schedule_item_id', 'スケジュール項目', 'text', { ref: 'schedule_items' }],
      ['description', '説明', 'long'],
      ['ai_comment', 'AI コメント', 'long'],
    ],
  },
  daily_task_picks: {
    sheet: '日別タスク（未使用）',
    about: 'アプリでは使わなくなった機能の過去データ',
    hidden: true,
    title: (r) => r.pick_date,
    columns: [
      ['pick_date', '日付', 'date'],
      ['member_id', 'メンバー', 'text', { ref: 'members', width: 90 }],
      ['task_id', 'タスク', 'long', { ref: 'tasks' }],
    ],
  },
};

// どの表でも右端に置く列。ID は普段使わないので隠す
const TAIL_COLUMNS = [
  ['created_at', '登録日時', 'datetime'],
  ['updated_at', '更新日時', 'datetime'],
  ['id', 'ID', 'text', { hidden: true }],
];

const CHANGE_SHEET = '変更履歴';
const CHANGE_COLUMNS = [
  ['id', '番号', 'number'],
  ['changed_at', '日時', 'datetime'],
  ['changed_by', '操作した人', 'text', { width: 200 }],
  ['operation', '操作', 'choice', { width: 70 }],
  ['table', '表', 'text', { width: 110 }],
  ['target', '対象', 'long'],
  ['summary', '変更内容', 'text', { width: 420, wrap: true }],
  ['record_id', '対象ID', 'text', { hidden: true }],
  ['old_data', '変更前（全項目）', 'text', { hidden: true }],
  ['new_data', '変更後（全項目）', 'text', { hidden: true }],
];
const CHANGE_HIGHLIGHTS = [
  { column: 'operation', value: '追加', background: '#d9ead3' },
  { column: 'operation', value: '変更', background: '#fce8b2' },
  { column: 'operation', value: '削除', background: '#f4c7c3' },
];
const OPERATIONS = { INSERT: '追加', UPDATE: '変更', DELETE: '削除' };
const STATUS_SHEET = '状況';

const DESIGN_VERSION = 2; // 見た目の設定を変えたら増やす（次の控えで全シートに反映される）
const PAGE_SIZE = 2000; // export_backup が1回に返す変更履歴の上限
const OVERLAP = 200; // 同時に保存された履歴の取りこぼしを防ぐため、少し前から読み直す
const CELL_LIMIT = 49000; // 1セルの上限は5万文字

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('バックアップ')
    .addItem('今すぐ控えを取る', 'runBackup')
    .addItem('初期設定', 'setup')
    .addToUi();
}

function setup() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const questions = [
    ['SUPABASE_URL', 'Supabase の Project URL（https://….supabase.co）'],
    ['SUPABASE_KEY', 'Supabase の anon キー（または publishable キー）'],
    ['BACKUP_TOKEN', 'create_backup_token() で発行したトークン'],
  ];
  const answers = {};
  for (const [key, label] of questions) {
    const res = ui.prompt('初期設定', label, ui.ButtonSet.OK_CANCEL);
    if (res.getSelectedButton() !== ui.Button.OK) return;
    answers[key] = res.getResponseText().trim();
  }
  answers.SUPABASE_URL = answers.SUPABASE_URL.replace(/\/+$/, '');
  props.setProperties(answers);

  backup_(); // 失敗したらここで止まり、定期実行は登録されない

  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'runBackup')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('runBackup').timeBased().everyHours(1).create();
  ui.alert('設定が完了しました。これから1時間ごとに自動で控えを取ります。');
}

/** 定期実行とメニューの入口。失敗したら1日1回までメールで知らせる */
function runBackup() {
  const props = PropertiesService.getScriptProperties();
  try {
    backup_();
    props.deleteProperty('LAST_ALERT_AT');
  } catch (e) {
    const last = Number(props.getProperty('LAST_ALERT_AT') || 0);
    if (Date.now() - last > 24 * 60 * 60 * 1000) {
      MailApp.sendEmail(
        Session.getEffectiveUser().getEmail(),
        '【要確認】財務管理アプリの控えに失敗しました',
        `エラー: ${e.message}\n\n` +
          'Supabase が停止している場合は、ダッシュボードの Resume project で復旧してください。\n' +
          `シート: ${SpreadsheetApp.getActiveSpreadsheet().getUrl()}`,
      );
      props.setProperty('LAST_ALERT_AT', String(Date.now()));
    }
    throw e;
  }
}

function backup_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) throw new Error('別の控えが実行中です');
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const known = lastChangeIds_(ss.getSheetByName(CHANGE_SHEET));
    let cursor = Math.max(0, Math.max(0, ...known) - OVERLAP);
    const data = fetchBackup_(cursor);

    // 復元に使う JSON を最初に確保する
    const savedFile = saveJson_(data);

    const changes = [...data.changes];
    for (let page = data.changes; page.length === PAGE_SIZE; ) {
      cursor = page[page.length - 1].id;
      page = fetchBackup_(cursor).changes;
      changes.push(...page);
    }

    const name = nameFinder_(data.tables);
    const added = changes.filter((c) => !known.has(c.id));
    addChanges_(ss, added, name);
    for (const [table, config] of Object.entries(TABLES)) {
      writeTable_(getSheet_(ss, config.sheet), config, data.tables[table], name);
    }
    writeStatus_(ss, data, added.length, savedFile);
    arrangeSheets_(ss);
  } finally {
    lock.releaseLock();
  }
}

function fetchBackup_(afterChangeId) {
  const props = PropertiesService.getScriptProperties();
  const res = UrlFetchApp.fetch(`${props.getProperty('SUPABASE_URL')}/rest/v1/rpc/export_backup`, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: props.getProperty('SUPABASE_KEY') },
    payload: JSON.stringify({
      p_token: props.getProperty('BACKUP_TOKEN'),
      p_after_change_id: afterChangeId,
    }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error(`Supabase から読み取れません (HTTP ${res.getResponseCode()}): ${res.getContentText().slice(0, 300)}`);
  }
  return JSON.parse(res.getContentText());
}

/** 前回から内容が変わっていれば、全データを新しい JSON ファイルとして保存する */
function saveJson_(data) {
  const props = PropertiesService.getScriptProperties();
  const digest = Utilities.base64Encode(
    Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      JSON.stringify(data.tables),
      Utilities.Charset.UTF_8,
    ),
  );
  if (digest === props.getProperty('LAST_DIGEST')) return null;

  let folderId = props.getProperty('FOLDER_ID');
  if (!folderId) {
    folderId = DriveApp.createFolder('財務管理アプリ 控え（JSON）').getId();
    props.setProperty('FOLDER_ID', folderId);
  }
  const stamp = Utilities.formatDate(new Date(data.exported_at), 'Asia/Tokyo', 'yyyy-MM-dd_HHmm');
  const name = `finance_${stamp}.json`;
  const body = JSON.stringify({ exported_at: data.exported_at, tables: data.tables }, null, 1);
  DriveApp.getFolderById(folderId).createFile(name, body, 'application/json');
  props.setProperty('LAST_DIGEST', digest);
  return name;
}

// ---------------------------------------------------------------
// シートへの書き込み
// ---------------------------------------------------------------

/** 取り込み済みの変更履歴の番号。手で並べ替えられていても漏れないよう全行を読む。見出しが今の形でなければ、空として全件を取り直す */
function lastChangeIds_(sheet) {
  if (!sheet || !hasChangeHeader_(sheet)) return new Set();
  const rows = sheet.getLastRow() - 1;
  if (rows <= 0) return new Set();
  return new Set(sheet.getRange(2, 1, rows, 1).getValues().map((r) => Number(r[0])));
}

function hasChangeHeader_(sheet) {
  if (sheet.getLastRow() === 0) return false;
  ensureSize_(sheet, 1, CHANGE_COLUMNS.length);
  const header = sheet.getRange(1, 1, 1, CHANGE_COLUMNS.length).getValues()[0];
  return CHANGE_COLUMNS.every(([, label], i) => header[i] === label);
}

function addChanges_(ss, changes, name) {
  let sheet = getSheet_(ss, CHANGE_SHEET);
  if (!hasChangeHeader_(sheet)) {
    // 古い形のシートは消さずに名前を変えて残し、新しい形で作り直す
    if (sheet.getLastRow() > 1) {
      sheet.setName(`${CHANGE_SHEET}（旧 ${formatTime_(new Date())}）`.replace(/:/g, '-'));
      sheet = getSheet_(ss, CHANGE_SHEET);
    }
    ensureSize_(sheet, 2, CHANGE_COLUMNS.length);
    sheet.clearContents();
    sheet.getRange(1, 1, 1, CHANGE_COLUMNS.length).setValues([CHANGE_COLUMNS.map(([, label]) => label)]);
  }
  design_(sheet, CHANGE_COLUMNS, CHANGE_HIGHLIGHTS);
  if (changes.length === 0) return;

  const rows = changes
    .map((c) => {
      const config = TABLES[c.table_name];
      const row = c.new_data || c.old_data;
      return [
        c.id,
        text_(formatTime_(c.changed_at)),
        text_(c.changed_by_email || 'Supabase 管理画面など'),
        OPERATIONS[c.operation],
        text_(config ? config.sheet : c.table_name),
        text_(config ? config.title(row, name) || '' : ''),
        text_(describeChange_(config, c, name)),
        text_(c.record_id),
        cell_(c.old_data),
        cell_(c.new_data),
      ];
    })
    .reverse();
  sheet.insertRowsBefore(2, rows.length);
  styleRows_(sheet, CHANGE_COLUMNS, 2, rows.length); // 見出しの書式を引き継がないようにする
  sheet.getRange(2, 1, rows.length, CHANGE_COLUMNS.length).setValues(rows);
}

/** 変更された項目を「金額: ¥100 → ¥200」の形で1行ずつ並べる */
function describeChange_(config, change, name) {
  if (change.operation !== 'UPDATE') return '';
  const columns = config ? columnsFor_(config, change.new_data) : [];
  return Object.keys(change.new_data)
    .filter((k) => k !== 'updated_at')
    .filter((k) => JSON.stringify(change.old_data[k]) !== JSON.stringify(change.new_data[k]))
    .map((k) => {
      const column = columns.find(([key]) => key === k) || [k, k, 'text'];
      const toText = (v) => {
        const shown = display_(column, v, name);
        if (shown === '') return '（空）';
        return column[2] === 'yen' ? `¥${Number(shown).toLocaleString('ja-JP')}` : String(shown);
      };
      return `${column[1]}: ${toText(change.old_data[k])} → ${toText(change.new_data[k])}`;
    })
    .join('\n')
    .slice(0, CELL_LIMIT);
}

function writeTable_(sheet, config, rows, name) {
  const columns = columnsFor_(config, rows[0]);
  const sorted = [...rows].sort(
    config.sort || ((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
  );
  const values = [
    columns.map(([, label]) => label),
    ...sorted.map((r) =>
      columns.map((column) => {
        const v = display_(column, r[column[0]], name);
        return typeof v === 'number' ? v : cell_(v);
      }),
    ),
  ];
  overwrite_(sheet, values);
  design_(sheet, columns, config.highlights || []);
}

/** 表示する列。設定にない列（後から DB に増えた列）は、元の列名のまま日時の手前に足す */
function columnsFor_(config, row) {
  if (!row) return [...config.columns, ...TAIL_COLUMNS];
  const known = [...config.columns, ...TAIL_COLUMNS].map(([key]) => key);
  const extra = Object.keys(row).filter((k) => !known.includes(k)).map((k) => [k, k, 'text']);
  return [...config.columns, ...extra, ...TAIL_COLUMNS].filter(([key]) => key in row);
}

/** DB の値を、人が読む形に直す */
function display_([, , type, options = {}], value, name) {
  if (options.labels && value !== null && value !== undefined) {
    return options.labels[value] ?? String(value);
  }
  const isEmpty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
  if (isEmpty) return options.empty || '';
  if (options.ref) return [].concat(value).map((id) => name(options.ref, id)).join('、');
  if (type === 'month') return String(value).slice(0, 7);
  if (type === 'datetime') return formatTime_(value).slice(0, 16);
  return value;
}

/** (表, ID) から名前を引く関数を作る。削除済みなどで見つからなければ ID を返す */
function nameFinder_(tables) {
  const maps = {};
  for (const [table, rows] of Object.entries(tables)) maps[table] = new Map(rows.map((r) => [r.id, r]));
  const name = (table, id) => {
    const row = maps[table] && maps[table].get(id);
    return (row && TABLES[table].title(row, name)) || String(id);
  };
  return name;
}

function writeStatus_(ss, data, added, savedFile) {
  const props = PropertiesService.getScriptProperties();
  const sheet = getSheet_(ss, STATUS_SHEET);
  if (savedFile) props.setProperty('LAST_FILE', savedFile);
  const link = (name) => `=HYPERLINK("#gid=${ss.getSheetByName(name).getSheetId()}","${name}")`;
  const tables = Object.entries(TABLES);
  const rows = [
    ['財務管理アプリ 控え', '', ''],
    ['1時間ごとに自動で更新します。ここを編集してもアプリには反映されず、次の更新で上書きされます。', '', ''],
    ['', '', ''],
    ['最後に控えを取った日時', text_(formatTime_(data.exported_at)), ''],
    ['今回増えた変更履歴', added, ''],
    ['最新の全データファイル', text_(props.getProperty('LAST_FILE') || ''), ''],
    ['全データファイルの保存先', DriveApp.getFolderById(props.getProperty('FOLDER_ID')).getUrl(), ''],
    ['', '', ''],
    ['シート', '件数', '内容'],
    ...tables
      .filter(([, c]) => !c.hidden)
      .map(([t, c]) => [link(c.sheet), data.tables[t].length, c.about]),
    [link(CHANGE_SHEET), Math.max(0, ss.getSheetByName(CHANGE_SHEET).getLastRow() - 1), 'アプリでの追加・変更・削除の記録（新しいものが上）'],
    ['', '', ''],
    ['非表示のシート', '件数', '画面左下の「≡」から開けます'],
    ...tables.filter(([, c]) => c.hidden).map(([t, c]) => [c.sheet, data.tables[t].length, c.about]),
  ];
  overwrite_(sheet, rows);
  designStatus_(sheet, rows);
}

// ---------------------------------------------------------------
// 見た目。控えそのものを止めないよう、失敗しても記録だけして続ける
// ---------------------------------------------------------------

/** 列の構成か DESIGN_VERSION が変わったときだけ適用する。普段は、手で変えた列幅やフィルタを保つ */
function onceDesigned_(target, sheet, layout, apply) {
  const props = PropertiesService.getDocumentProperties();
  const key = `DESIGN_${target}_${sheet.getSheetId()}`;
  const current = `${DESIGN_VERSION}:${layout}`;
  if (props.getProperty(key) === current) return;
  try {
    apply();
    props.setProperty(key, current);
  } catch (e) {
    console.error(`${sheet.getName()} の見た目を整えられませんでした: ${e.message}`);
  }
}

function design_(sheet, columns, highlights) {
  onceDesigned_('TABLE', sheet, columns.map(([key]) => key).join(), () => {
    const maxRows = sheet.getMaxRows();
    const width = columns.length;
    const all = sheet.getRange(1, 1, maxRows, width);

    if (sheet.getFilter()) sheet.getFilter().remove();
    sheet.getBandings().forEach((b) => b.remove());
    sheet.showColumns(1, sheet.getMaxColumns());
    all.clearFormat();
    styleRows_(sheet, columns, 1, maxRows);
    // 改行の多い備考などで行が縦に伸びないよう、高さをそろえる（全文はセルを選ぶと読める）
    if (!columns.some(([, , , options = {}]) => options.wrap)) sheet.setRowHeightsForced(2, maxRows - 1, 24);

    columns.forEach(([, , type, options = {}], i) => {
      sheet.setColumnWidth(i + 1, options.width || TYPES[type].width);
      if (options.hidden) sheet.hideColumns(i + 1);
    });

    all.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
      .setHeaderRowColor('#1e293b').setFirstRowColor('#ffffff').setSecondRowColor('#f8fafc');
    sheet.getRange(1, 1, 1, width).setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.setRowHeight(1, 30);
    sheet.setFrozenRows(1);
    all.createFilter();

    sheet.setConditionalFormatRules(
      highlights.flatMap(({ column, value, color, background, wholeRow }) => {
        const index = columns.findIndex(([key]) => key === column) + 1;
        if (index === 0) return [];
        const cell = sheet.getRange(1, index).getA1Notation().replace(/^([A-Z]+)/, '$$$1');
        const rule = SpreadsheetApp.newConditionalFormatRule()
          .whenFormulaSatisfied(`=${cell}="${value}"`)
          .setRanges([wholeRow ? all : sheet.getRange(1, index, maxRows, 1)]);
        if (color) rule.setFontColor(color);
        if (background) rule.setBackground(background);
        return [rule.build()];
      }),
    );
    warnOnEdit_(sheet);
  });
}

/** 指定した行に、列の種類ごとの書式を付ける */
function styleRows_(sheet, columns, row, count) {
  sheet.getRange(row, 1, count, columns.length)
    .setFontSize(10).setFontColor('#000000').setFontWeight('normal').setHorizontalAlignment('left')
    .setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  columns.forEach(([, , type, options = {}], i) => {
    const style = TYPES[type];
    const range = sheet.getRange(row, i + 1, count, 1);
    if (style.format) range.setNumberFormat(style.format).setHorizontalAlignment('right');
    if (style.align) range.setHorizontalAlignment(style.align);
    if (options.wrap) range.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  });
}

function designStatus_(sheet, rows) {
  onceDesigned_('STATUS', sheet, String(rows.length), () => {
    sheet.getRange(1, 1, sheet.getMaxRows(), 3).clearFormat().setFontSize(10).setVerticalAlignment('middle');
    [200, 230, 420].forEach((w, i) => sheet.setColumnWidth(i + 1, w));
    sheet.getRange(1, 1).setFontSize(16).setFontWeight('bold');
    sheet.getRange(2, 1).setFontColor('#64748b');
    sheet.getRange(4, 1, 4, 1).setFontWeight('bold');
    sheet.getRange(4, 2, 4, 1).setHorizontalAlignment('left').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    rows.forEach((r, i) => {
      if (r[1] !== '件数') return;
      sheet.getRange(i + 1, 1, 1, 3).setBackground('#1e293b').setFontColor('#ffffff').setFontWeight('bold');
      sheet.getRange(i + 1, 2, rows.length - i, 1).setHorizontalAlignment('center');
    });
    sheet.setHiddenGridlines(true);
    warnOnEdit_(sheet);
  });
}

/** 自動で上書きされるシートなので、手で編集しようとしたら警告を出す */
function warnOnEdit_(sheet) {
  if (sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).length > 0) return;
  sheet.protect().setDescription('自動更新のため編集不要').setWarningOnly(true);
}

/** シートの並び順と表示・非表示を整える */
function arrangeSheets_(ss) {
  onceDesigned_('ORDER', ss.getSheetByName(STATUS_SHEET), '', () => {
    const tables = Object.values(TABLES);
    const main = ['案件', '経費', '立替精算'];
    const others = tables.filter((c) => !c.hidden && !main.includes(c.sheet)).map((c) => c.sheet);
    const hidden = tables.filter((c) => c.hidden).map((c) => c.sheet);
    [STATUS_SHEET, ...main, CHANGE_SHEET, ...others, ...hidden].forEach((n, i) => {
      ss.setActiveSheet(ss.getSheetByName(n));
      ss.moveActiveSheet(i + 1);
    });
    ss.setActiveSheet(ss.getSheetByName(STATUS_SHEET));
    hidden.forEach((n) => ss.getSheetByName(n).hideSheet());

    // 新規作成時に最初からある空のシートを片付ける
    const blank = ss.getSheetByName('シート1');
    if (blank && blank.getLastRow() === 0) ss.deleteSheet(blank);
  });
}

// ---------------------------------------------------------------
// 小さな部品
// ---------------------------------------------------------------

function getSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name, ss.getNumSheets());
}

/** 中身を values に置き換える。途中で止まってもシートが空にならないよう、先に書いてから余りを消す */
function overwrite_(sheet, values) {
  const rows = values.length;
  const columns = values[0].length;
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  ensureSize_(sheet, rows, columns);
  sheet.getRange(1, 1, rows, columns).setValues(values);
  if (lastRow > rows) {
    sheet.getRange(rows + 1, 1, lastRow - rows, Math.max(columns, lastColumn)).clearContent();
  }
  if (lastColumn > columns) {
    sheet.getRange(1, columns + 1, rows, lastColumn - columns).clearContent();
  }
}

/** 行や列が足りなければ増やす（シートの大きさを超える範囲には書き込めないため） */
function ensureSize_(sheet, rows, columns) {
  const maxRows = sheet.getMaxRows();
  const maxColumns = sheet.getMaxColumns();
  if (rows > maxRows) sheet.insertRowsAfter(maxRows, rows - maxRows);
  if (columns > maxColumns) sheet.insertColumnsAfter(maxColumns, columns - maxColumns);
}

function formatTime_(time) {
  return Utilities.formatDate(new Date(time), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');
}

/** 先頭に ' を付け、数式や日付への自動変換を防いで文字のまま書き込む */
function text_(s) {
  return s === '' ? '' : `'${s}`;
}

function cell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return text_(s.length > CELL_LIMIT ? `${s.slice(0, CELL_LIMIT)}…（省略。全文は JSON を参照）` : s);
}
