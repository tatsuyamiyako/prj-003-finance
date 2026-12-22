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

const SHEETS = {
  projects: '案件',
  expenses: '経費',
  settlements: '立替精算',
  schedules: 'スケジュール',
  schedule_items: 'スケジュール項目',
  members: 'メンバー',
  businesses: '事業',
  expense_categories: '経費カテゴリ',
  tasks: 'タスク（未使用）',
  daily_task_picks: '日別タスク（未使用）',
};

// ID の列に、読める名前の列を添えるための対応表
const REFERENCES = {
  project_id: ['projects', (r) => [r.code, r.client_name, r.name].filter(Boolean).join(' / ')],
  schedule_id: ['schedules', (r) => r.title],
  business_id: ['businesses', (r) => r.name],
  category_id: ['expense_categories', (r) => r.name],
  member_id: ['members', (r) => r.name],
  paid_by_member_id: ['members', (r) => r.name],
  split_member_ids: ['members', (r) => r.name],
  assignee_ids: ['members', (r) => r.name],
};

// 見たい列を左に寄せる。ここにない列はその後ろ、LAST_COLUMNS は右端に並べる
const FIRST_COLUMNS = [
  'code', 'incurred_on', 'period_month', 'title', 'name', 'client_name', 'description',
  'amount', 'settled_amount', 'revenue_excl_tax', 'revenue_incl_tax', 'final_revenue',
  'revenue_month', 'payment_month', 'status', 'invoice_status', 'payment_status',
  'start_date', 'due_date', 'is_done',
];
const LAST_COLUMNS = ['created_at', 'updated_at', 'id'];

const CHANGE_SHEET = '変更履歴';
const CHANGE_HEADER = ['番号', '日時', '操作者', '操作', '表', '対象ID', '変更前', '変更後'];
const OPERATIONS = { INSERT: '追加', UPDATE: '変更', DELETE: '削除' };
const STATUS_SHEET = '状況';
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
    const changeSheet = getSheet_(ss, CHANGE_SHEET);
    if (changeSheet.getLastRow() === 0) {
      changeSheet.appendRow(CHANGE_HEADER);
      changeSheet.setFrozenRows(1);
    }

    const known = lastChangeIds_(changeSheet);
    let cursor = Math.max(0, Math.max(0, ...known) - OVERLAP);
    const data = fetchBackup_(cursor);

    // 復元に使う JSON を最初に確保する
    const savedFile = saveJson_(data);

    let page = data.changes;
    let added = 0;
    for (;;) {
      const fresh = page.filter((c) => !known.has(c.id));
      appendChanges_(changeSheet, fresh);
      added += fresh.length;
      if (page.length < PAGE_SIZE) break;
      cursor = page[page.length - 1].id;
      page = fetchBackup_(cursor).changes;
    }

    for (const [table, name] of Object.entries(SHEETS)) {
      writeTable_(getSheet_(ss, name), data.tables[table], data.tables);
    }
    writeStatus_(ss, data, added, savedFile);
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

function lastChangeIds_(sheet) {
  const rows = Math.min(sheet.getLastRow() - 1, OVERLAP * 2);
  if (rows <= 0) return new Set();
  const start = sheet.getLastRow() - rows + 1;
  return new Set(sheet.getRange(start, 1, rows, 1).getValues().map((r) => Number(r[0])));
}

function appendChanges_(sheet, changes) {
  if (changes.length === 0) return;
  const rows = changes.map((c) => [
    c.id,
    text_(formatTime_(c.changed_at)),
    text_(c.changed_by_email || '（Supabase 管理画面など）'),
    OPERATIONS[c.operation],
    SHEETS[c.table_name] || c.table_name,
    text_(c.record_id),
    cell_(c.old_data),
    cell_(c.new_data),
  ]);
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, CHANGE_HEADER.length).setValues(rows);
}

function writeTable_(sheet, rows, tables) {
  sheet.clearContents();
  if (rows.length === 0) return;

  const keys = Object.keys(rows[0]);
  const columns = [
    ...FIRST_COLUMNS.filter((c) => keys.includes(c)),
    ...keys.filter((c) => !FIRST_COLUMNS.includes(c) && !LAST_COLUMNS.includes(c)),
    ...LAST_COLUMNS.filter((c) => keys.includes(c)),
  ];
  const sorted = [...rows].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const refs = columns.filter((c) => REFERENCES[c]);
  const lookups = {};
  for (const c of refs) {
    const [table, label] = REFERENCES[c];
    lookups[c] = new Map(tables[table].map((r) => [r.id, label(r)]));
  }

  const lead = columns.filter((c) => FIRST_COLUMNS.includes(c));
  const rest = columns.filter((c) => !FIRST_COLUMNS.includes(c));
  const header = [...lead, ...refs.map((c) => `${c}（名称）`), ...rest];
  const values = sorted.map((r) => [
    ...lead.map((c) => cell_(r[c])),
    ...refs.map((c) => text_([].concat(r[c] || []).map((id) => lookups[c].get(id) || id).join('、'))),
    ...rest.map((c) => cell_(r[c])),
  ]);
  sheet.getRange(1, 1, values.length + 1, header.length).setValues([header, ...values]);
  sheet.setFrozenRows(1);
}

function writeStatus_(ss, data, added, savedFile) {
  const props = PropertiesService.getScriptProperties();
  const sheet = getSheet_(ss, STATUS_SHEET);
  if (savedFile) props.setProperty('LAST_FILE', savedFile);
  sheet.clearContents();
  const rows = [
    ['最後に控えを取った日時', text_(formatTime_(data.exported_at))],
    ['今回追記した変更履歴', added],
    ['最新の JSON ファイル', props.getProperty('LAST_FILE') || ''],
    ['JSON の保存先', DriveApp.getFolderById(props.getProperty('FOLDER_ID')).getUrl()],
    ...Object.entries(SHEETS).map(([t, name]) => [`${name}の件数`, data.tables[t].length]),
  ];
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);
}

function getSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name, ss.getNumSheets());
}

function formatTime_(iso) {
  return Utilities.formatDate(new Date(iso), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');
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
