# 入力データの保護（変更履歴とスプレッドシート控え）

| 仕組み | 守れるもの | 場所 |
|---|---|---|
| 変更履歴 `change_log` | 誤って消した・上書きした内容 | Supabase 内（`supabase/migrations/0017_create_change_log.sql`） |
| スプレッドシート控え | Supabase 自体が使えなくなった場合（失うのは最大で直近1時間ほど） | Google ドライブ（`backup/Code.gs`） |

- 変更履歴はデータベースが自動で記録する。アプリ、管理画面のどちらから変更しても残る
- 控えには売上などが載る。**シートと JSON フォルダの共有相手は絞ること**
- リポジトリは公開設定のため、控えのファイルやトークンを置かないこと

## 初期設定

### 1. Supabase

1. ダッシュボードの SQL Editor に `supabase/migrations/0017_create_change_log.sql` の全文を貼り付けて実行する
2. 続けて次を実行し、表示されたトークンを控える（この1回しか表示されない）

   ```sql
   select create_backup_token();
   ```

   なくした場合や漏れた場合は、もう一度実行する。古いトークンは使えなくなるので、手順2の初期設定もやり直す。

### 2. スプレッドシート

1. 新しい Google スプレッドシートを作り、「拡張機能」→「Apps Script」を開く
2. 最初から入っているコードを消し、`backup/Code.gs` の全文を貼り付けて保存する
3. スプレッドシートを再読み込みし、メニューの「バックアップ」→「初期設定」を選ぶ
4. Google の承認画面で許可する。承認後に入力欄が出なければ、もう一度「初期設定」を選ぶ
5. Project URL、anon キー、トークンを順に入力する（URL とキーはアプリの環境変数 `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` と同じ値）

「設定が完了しました」と出れば、最初の控えが済み、以後は1時間ごとに動く。失敗したときは、設定した人の Google アカウントにメールが届く（1日1回まで）。

## 誤って消した・上書きしたときに戻す

1. シート「変更履歴」で該当する行を探し、「番号」を確認する。急ぐ場合は SQL Editor で直接探す

   ```sql
   select id, changed_at, changed_by_email, operation, table_name, old_data
   from change_log order by id desc limit 50;
   ```

2. SQL Editor で実行する（123 は番号）

   ```sql
   select restore_change(123);
   ```

- 同じ操作で一緒に変わった行もまとめて戻る（例: スケジュールと配下の項目、案件と経費の紐付け）
- 戻した後の行は変更前の内容になる。その変更より後に同じ行を編集していた場合、その編集も上書きされる（履歴には残る）
- 「参照先が別の操作で削除されています」と出たら、先に案件やメンバーなどの削除を戻す
- Google カレンダーから消えた予定は自動では戻らない。必要ならスケジュール画面から反映し直す

## Supabase のデータを丸ごと失ったとき

1. 新しい Supabase プロジェクトを作り、`supabase/migrations/` を番号順に実行する。**`0004` の直前だけ、先に `drop view project_profits;` を実行する**（空のデータベースでは 0004 がそのままでは通らないため）
2. ドライブの「財務管理アプリ 控え（JSON）」から最新のファイルを開き、`backup/restore.sql` の指示どおりに貼り付けて実行する
3. ログイン用アカウントは控えに含まれないため、Supabase の Authentication で作り直す
4. Vercel の環境変数を新しい URL とキーに変更する
5. **新しいスプレッドシート**で初期設定をやり直す（履歴の番号が1から始まるため、古いシートを使い回すと追記が漏れる）

## 表や列を増やしたとき

- 列の追加: 対応不要。履歴にも控えにも自動で入る
- 表の追加: 新しいマイグレーションで `log_change` / `log_truncate` トリガーを付け、`export_backup` と `restore_change` の表の一覧に加える。`backup/Code.gs` の `SHEETS` と `backup/restore.sql` の一覧にも加え、Apps Script に貼り直す
