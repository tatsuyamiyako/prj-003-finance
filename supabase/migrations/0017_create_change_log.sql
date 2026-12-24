-- 入力データ保護: 変更履歴の自動記録と、スプレッドシート控え用の読み出し口
-- 追加のみ。既存のテーブル・データ・ビューは変更しない。
-- 使い方は docs/backup.md を参照。

-- ---------------------------------------------------------------
-- 1. 変更履歴
-- ---------------------------------------------------------------

create table change_log (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  -- 同じ操作でまとめて変わった行を束ねる番号（例: スケジュール削除と配下の項目）
  transaction_id bigint not null,
  -- アプリ利用者。Supabase の管理画面から直接変更した場合は null
  changed_by uuid,
  changed_by_email text,
  operation text not null check (operation in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id uuid not null,
  old_data jsonb,
  new_data jsonb
);

create index change_log_record_idx on change_log (table_name, record_id);
create index change_log_transaction_idx on change_log (transaction_id);

-- アプリからは読み書きできない（記録は下のトリガーだけが行う）
alter table change_log enable row level security;
revoke all on change_log from public, anon, authenticated, service_role;

create function log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;

  -- 中身が変わらない保存（更新日時だけの変化）は記録しない
  if tg_op = 'UPDATE' and v_old - 'updated_at' = v_new - 'updated_at' then
    return null;
  end if;

  insert into public.change_log
    (transaction_id, changed_by, changed_by_email, operation, table_name, record_id, old_data, new_data)
  values (
    pg_catalog.txid_current(),
    auth.uid(),
    auth.jwt() ->> 'email',
    tg_op,
    tg_table_name,
    (coalesce(v_new, v_old) ->> 'id')::uuid,
    v_old,
    v_new
  );
  return null;
end;
$$;

-- TRUNCATE（全件消去）は行ごとのトリガーが動かないため、直前に全行を DELETE として残す
create function log_truncate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  execute format(
    'insert into public.change_log
       (transaction_id, changed_by, changed_by_email, operation, table_name, record_id, old_data)
     select pg_catalog.txid_current(), auth.uid(), auth.jwt() ->> ''email'', ''DELETE'', %L, t.id, to_jsonb(t)
     from %I.%I t',
    tg_table_name, tg_table_schema, tg_table_name
  );
  return null;
end;
$$;

revoke all on function log_change() from public, anon, authenticated, service_role;
revoke all on function log_truncate() from public, anon, authenticated, service_role;

do $$
declare
  t text;
begin
  foreach t in array array[
    'businesses', 'expense_categories', 'members', 'projects',
    'expenses', 'settlements', 'schedules', 'schedule_items'
  ] loop
    execute format(
      'create trigger log_change after insert or update or delete on public.%I
       for each row execute function public.log_change()', t);
    execute format(
      'create trigger log_truncate before truncate on public.%I
       for each statement execute function public.log_truncate()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------
-- 2. 復元
-- ---------------------------------------------------------------

-- 指定した履歴と、同じ操作で一緒に変わった行を、すべて変更前の内容に戻す。
-- 復元そのものも変更履歴に残る。Supabase の SQL Editor からのみ実行できる。
create function restore_change(p_change_id bigint) returns integer
language plpgsql set search_path = '' as $$
declare
  c record;
  v_transaction_id bigint;
  v_columns text;
  v_updates text;
  v_count integer := 0;
begin
  select transaction_id into v_transaction_id from public.change_log where id = p_change_id;
  if not found then
    raise exception '変更履歴 % が見つかりません', p_change_id;
  end if;

  -- 参照先（案件やスケジュール）を先に戻す。同じ行が複数回変わっていれば、最も古い内容が最後に適用される
  for c in
    select * from public.change_log
    where transaction_id = v_transaction_id and operation in ('UPDATE', 'DELETE')
    order by
      array_position(array[
        'businesses', 'expense_categories', 'members', 'projects',
        'schedules', 'schedule_items', 'expenses', 'settlements'
      ], table_name),
      id desc
  loop
    select
      string_agg(format('%I', a.attname), ', '),
      string_agg(format('%1$I = excluded.%1$I', a.attname), ', ') filter (where a.attname <> 'id')
    into v_columns, v_updates
    from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', c.table_name)::regclass
      and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      and c.old_data ? a.attname;

    execute format(
      'insert into public.%1$I (%2$s)
       select %2$s from jsonb_populate_record(null::public.%1$I, $1)
       on conflict (id) do update set %3$s',
      c.table_name, v_columns, v_updates
    ) using c.old_data;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception '変更履歴 % は新規追加の記録なので、戻す内容がありません', p_change_id;
  end if;
  return v_count;
exception when foreign_key_violation then
  raise exception '参照先（案件やメンバーなど）が別の操作で削除されています。先にその削除を復元してください: %', sqlerrm;
end;
$$;

revoke all on function restore_change(bigint) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------
-- 3. スプレッドシート控え用の読み出し口（読み取り専用）
-- ---------------------------------------------------------------

-- 合言葉（トークン）はハッシュだけを保存する。常に1件だけ有効
create table backup_token (
  only_row boolean primary key default true check (only_row),
  token_hash text not null,
  created_at timestamptz not null default now()
);

alter table backup_token enable row level security;
revoke all on backup_token from public, anon, authenticated, service_role;

-- トークンを発行する。再実行すると古いトークンは使えなくなる
create function create_backup_token() returns text
language plpgsql set search_path = '' as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into public.backup_token (token_hash)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  on conflict (only_row) do update set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end;
$$;

revoke all on function create_backup_token() from public, anon, authenticated, service_role;

-- 全データと、p_after_change_id より後の変更履歴（最大2000件）をまとめて返す
create function export_backup(p_token text, p_after_change_id bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tables jsonb := '{}';
  v_rows jsonb;
  v_changes jsonb;
  t text;
begin
  if not exists (
    select 1 from public.backup_token
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  ) then
    raise exception 'invalid backup token' using errcode = '42501';
  end if;

  foreach t in array array[
    'businesses', 'expense_categories', 'members', 'projects',
    'expenses', 'settlements', 'schedules', 'schedule_items',
    'tasks', 'daily_task_picks'
  ] loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x) order by x.id), ''[]'') from public.%I x', t
    ) into v_rows;
    v_tables := v_tables || jsonb_build_object(t, v_rows);
  end loop;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') into v_changes
  from (
    select * from public.change_log where id > p_after_change_id order by id limit 2000
  ) x;

  return jsonb_build_object('exported_at', now(), 'tables', v_tables, 'changes', v_changes);
end;
$$;

revoke all on function export_backup(text, bigint) from public, authenticated, service_role;
grant execute on function export_backup(text, bigint) to anon;
