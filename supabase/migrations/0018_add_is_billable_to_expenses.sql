-- お客さんに実費で請求する経費の印。請求書を開いたときに品目として自動で入る
alter table expenses add column is_billable boolean not null default false;
