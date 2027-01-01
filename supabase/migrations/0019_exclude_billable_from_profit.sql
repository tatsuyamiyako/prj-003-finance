-- お客さんに実費で請求する経費（is_billable）を、利益の計算の経費から外す。
-- 売上に実費を含めない前提。0018 の後に実行する。データは変更しない。

create or replace view project_profits as
select
  p.id as project_id,
  p.code,
  p.name as project_name,
  p.client_name,
  b.name as business_name,
  p.status,
  p.revenue_month,
  p.revenue_excl_tax,
  coalesce(e.cost, 0) as cost,
  p.revenue_excl_tax - coalesce(e.cost, 0) as gross_profit,
  case
    when p.revenue_excl_tax = 0 then null
    else round((p.revenue_excl_tax - coalesce(e.cost, 0)) / p.revenue_excl_tax, 4)
  end as gross_margin
from projects p
left join businesses b on b.id = p.business_id
left join (
  select project_id, sum(amount) as cost
  from expenses
  where project_id is not null and not is_billable
  group by project_id
) e on e.project_id = p.id
where p.status <> 'lost';

-- billable_cost は、実費請求だけの月も経費一覧の月の選択肢に出すために足す
create or replace view monthly_summary as
with revenue as (
  select date_trunc('month', revenue_month)::date as month, sum(revenue_excl_tax) as revenue
  from projects
  where revenue_month is not null and status <> 'lost'
  group by 1
),
cost as (
  select
    date_trunc('month', incurred_on)::date as month,
    coalesce(sum(amount) filter (where not is_billable), 0) as cost,
    coalesce(sum(amount) filter (where is_billable), 0) as billable_cost
  from expenses
  group by 1
)
select
  coalesce(r.month, c.month) as month,
  coalesce(r.revenue, 0) as revenue,
  coalesce(c.cost, 0) as cost,
  coalesce(r.revenue, 0) - coalesce(c.cost, 0) as gross_profit,
  case
    when coalesce(r.revenue, 0) = 0 then null
    else round((coalesce(r.revenue, 0) - coalesce(c.cost, 0)) / r.revenue, 4)
  end as gross_margin,
  coalesce(c.billable_cost, 0) as billable_cost
from revenue r
full outer join cost c on c.month = r.month;
