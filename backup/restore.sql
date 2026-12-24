-- Supabase のデータを丸ごと失ったときに、控えの JSON から全データを復元する。
--
-- 新しい（空の）Supabase プロジェクト専用。稼働中のデータベースでは実行しないこと。
-- 案件か経費が1件でも入っていれば、何も変更せずに止まる。
--
-- 使い方: supabase/migrations/ を順に適用したあと、下の「ここに貼り付け」を
-- JSON ファイルの中身に置き換えて、SQL Editor で実行する。

do $restore$
declare
  backup jsonb := $json$ここに貼り付け$json$;
  t text;
begin
  if exists (select 1 from projects) or exists (select 1 from expenses) then
    raise exception 'すでにデータが入っています。空のプロジェクトでのみ実行できます';
  end if;

  -- 初期データ（ID が控えと異なる）を外してから入れ直す
  delete from members;
  delete from businesses;
  delete from expense_categories;

  -- 参照される表から順に入れる
  foreach t in array array[
    'businesses', 'expense_categories', 'members', 'projects', 'expenses',
    'settlements', 'schedules', 'schedule_items', 'tasks', 'daily_task_picks'
  ] loop
    execute format(
      'insert into %1$I select * from jsonb_populate_recordset(null::%1$I, $1)', t
    ) using case
      -- ログイン用アカウントは控えに含まれないため、紐付けは外しておく
      when t = 'members' then (
        select coalesce(jsonb_agg(m || '{"auth_user_id": null}'), '[]')
        from jsonb_array_elements(backup -> 'tables' -> t) m
      )
      else backup -> 'tables' -> t
    end;
  end loop;
end;
$restore$;
