# 財務管理アプリ（prj-003-finance）

BRÜSCAPE 社内専用の財務・案件管理アプリ。社外公開しない。
本番: https://prj-003-finance.vercel.app ／ リポジトリ: tatsuyamiyako/prj-003-finance

## 絶対ルール

- **案件管理・経費管理の既存データとコードは削除しない。** 代表の明示指示がない限り、破壊的変更は一切行わない
- **DB の `tasks` / `daily_task_picks` テーブル、`schedules.phase` カラムは未使用だが残置する。** 将来の独立タスクアプリで使う可能性があるため。「未使用だから」という理由で削除しない
- **DB の `schedules` / `schedule_items` テーブルと登録済みデータも残置する。** 画面は廃止したが、入力済みデータは消さない
- **マイグレーションは追記のみ。** `supabase/migrations/` の既存 `.sql` は書き換えない
- **`src/middleware.ts` を作らない。** 下記「既知の罠」参照

## 技術構成

| 項目 | 内容 |
|---|---|
| フレームワーク | Next.js 16.3.0（App Router / Turbopack） |
| ランタイム | React 19.2 / TypeScript 5 / Tailwind CSS v4 |
| DB・認証 | Supabase（Postgres + Auth）、`@supabase/ssr` |
| ホスティング | Vercel |
| Git 運用 | main に直接コミット。PR レビューは介さない |

## 認証とルーティング

`src/proxy.ts` が全リクエストを処理する。Next.js 16 で middleware が proxy に改称されたもの。

- Supabase セッションの更新と、未ログイン時の `/login` リダイレクトを担う
- matcher は静的アセットと `auth/callback` を除外
- 画面は `src/app/(dashboard)/` 配下、認証不要なのは `/login` と `/invoice/[id]` のみ

## 画面構成

| パス | 機能 |
|---|---|
| `/` | ダッシュボード（売上と経費の推移・今やること・経費の内訳・固定費の推移・案件の利益率・顧客と事業の内訳） |
| `/projects` | 案件管理（コード・売上・入金月・請求書・分配） |
| `/businesses` | 事業種別の追加と名前の変更（案件管理から開く）。案件の画面では登録済みから選ぶだけ |
| `/expenses` | 経費入力（固定費／変動費、立替者・案件紐付け、実費請求の印） |
| `/settlements` | 立替精算 |
| `/revenue-split` | 個人別売上 |
| `/invoice/[id]` | 請求書 PDF 出力（印刷レイアウト）。`expenses.is_billable` の経費を税率0%の品目として自動で入れる |

ダッシュボードの集計の決まりは `src/lib/analysis.ts` にある。

- 顧客の区分は全期間の受注回数で決める（5回以上＝ロイヤル、3〜4回＝準ロイヤル、2回＝リピート、1回＝新規。失注と売上0円は数えない）
- 顧客名の表記ゆれは表示時にまとめるだけで、DB の登録名は変えない
- 経費が紐付いていない案件は利益率が必ず100%になるため、順位から外す

経費の項目は一般的な勘定科目にそろえている（マイグレーション 0020）。使い分けの目安と、選べなくした以前の項目（撮影関連・撮影機材）は `src/lib/expense-categories.ts`。以前の項目も DB からは削除しない。

## データベース

稼働中のテーブル:
`businesses` / `expense_categories` / `members` / `projects` / `expenses` / `settlements`

ビュー: `project_profits` / `monthly_summary` / `advance_balances`

実費請求の経費（`expenses.is_billable`）は、`project_profits` と `monthly_summary` の `cost` に含めない（売上に実費を含めない前提）。`advance_balances`（立替精算）には含める。

**メンバーがチームを離れたら `src/lib/members.ts` の `LEFT_ON` に ID と離脱日を足す。** DB の `is_active` を false にしたり行を削除したりしない（過去の月の精算額・売上配分が変わるため）。

**残置（未使用・削除禁止）**: `tasks` / `daily_task_picks` / `project_phases` / `schedules`（`phase` カラム含む） / `schedule_items`
タスク管理機能は 2026-08-27 に分離・削除済み（コミット f4f1bde）。UI 側の参照は消したが、DB は将来の独立タスクアプリのために残している。
スケジュール機能（`/schedules`・`/gantt`・Google カレンダー連携）は 2026-12-22 に使わなくなったため画面とコードを削除した。登録済みデータと Google カレンダー上の予定は残している。戻すときは git 履歴から復元する。

## 入力データの保護

設定・復元の手順は `docs/backup.md`。

- **変更履歴:** 稼働中の8テーブルの追加・変更・削除を、DB トリガーが `change_log` に自動記録する。`select restore_change(番号)` で戻せる
- **スプレッドシート控え:** Apps Script（`backup/Code.gs`）が1時間ごとに `export_backup` を呼んで全データを控える。リポジトリのコードを直しただけでは反映されず、Apps Script への貼り直しが必要
- **表を追加したら** トリガーと控えの対象一覧にも加える
- **保存フォームは `src/app/(dashboard)/safe-form.tsx` の `SafeForm` を使う。** `<form action>` を直接使うと、保存失敗時に入力内容が消える

## 既知の罠

**1. Supabase 無料プランの自動停止**

7日間アクセスがないとプロジェクトが pause され、API ホストが DNS 解決しなくなる（NXDOMAIN）。症状はログイン画面の `Failed to fetch`。**コードの問題ではない。**

- 確認: `host <project-ref>.supabase.co` が NXDOMAIN を返すか
- 復旧: Supabase ダッシュボードの `Resume project`。データ・バックアップは全て保持される
- 実績: 2026-10-16 に発生、Resume で復旧
- 予防: `.github/workflows/supabase-keepalive.yml` が6時間ごとに軽いクエリを投げる（公式の目安が「1日に数リクエスト」のため）。GitHub の Actions Secrets に `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` の登録が必要。**Supabase の API キーを切り替えたら Secrets も更新する**
- 公開リポジトリの定期実行は60日間動きがないと GitHub に無効化される。同ワークフローが毎回自分を有効化し直して防いでいる。止まっていたら Actions 画面の `Enable workflow` で再開

**2. middleware と proxy の二重定義**

`src/middleware.ts` と `src/proxy.ts` が両方存在すると、Next.js 16 は起動時に例外を投げ、**dev サーバが全リクエストを無応答にする**（エラーは出るがサーバは落ちないため原因が見えにくい）。proxy.ts に一本化すること。

## 開発

```bash
npm run dev          # dev サーバ（.claude/launch.json の finance-dev も同じ）
npx tsc --noEmit     # 型チェック
npm run lint
```

環境変数は `.env.local`（`NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` ほか）。雛形は `.env.local.example`。

## 未着手の宿題

- 現在なし

@AGENTS.md
