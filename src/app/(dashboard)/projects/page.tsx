import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  formatYen,
  formatMonth,
  monthOptions,
  statusLabel,
  statusBadgeClass,
  PROJECT_STATUSES,
  type Project,
  clientLabel,
} from "@/lib/types";
import { PROJECT_VIEWS, isOverdue, todayInJapan } from "@/lib/project-views";
import { deleteProject, toggleSplitDone } from "./actions";
import { DeleteButton } from "../delete-button";
import { FilterForm } from "../filter-form";
import { Badge, PageHeader, primaryButtonClass, thClass, theadRowClass } from "../ui";

const STATUS_ORDER: Record<string, number> = {
  in_progress: 0,
  won: 1,
  delivered: 2,
  paid: 3,
  lost: 4,
};

const ALL = { value: "", label: "すべて" };

type Params = {
  view?: string;
  q?: string;
  status?: string;
  client?: string;
  invoice?: string;
  revenue_month?: string;
  payment_month?: string;
  sort?: string;
};

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  const { q, status, client, invoice, revenue_month, payment_month, sort } = params;
  const view = PROJECT_VIEWS.find((v) => v.value === params.view) ?? PROJECT_VIEWS[0];
  const today = todayInJapan();

  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select("*")
    .order("created_at", { ascending: false });
  const allProjects = (data ?? []) as Project[];

  const clients = [...new Set(allProjects.map((p) => p.client_name))].sort((a, b) =>
    a.localeCompare(b, "ja"),
  );

  const keyword = q?.trim().toLowerCase();
  const matched = allProjects.filter(
    (p) =>
      (!keyword ||
        [p.code, p.name, p.client_name].some((v) => v?.toLowerCase().includes(keyword))) &&
      (!status || p.status === status) &&
      (!client || p.client_name === client) &&
      (!invoice || p.invoice_status === invoice) &&
      (!revenue_month || p.revenue_month?.startsWith(revenue_month)) &&
      (!payment_month || p.payment_month?.startsWith(payment_month)),
  );
  const projects = matched.filter((p) => view.match(p, today));

  if (sort === "code_asc") {
    projects.sort((a, b) => a.code.localeCompare(b.code));
  } else if (sort === "code_desc") {
    projects.sort((a, b) => b.code.localeCompare(a.code));
  } else if (sort === "status_active") {
    projects.sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99) ||
        a.code.localeCompare(b.code),
    );
  }

  const hasFilter = !!(q || status || client || invoice || revenue_month || payment_month);
  const total = projects.reduce((s, p) => s + Number(p.revenue_excl_tax), 0);

  function urlWith(changes: Partial<Params>) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...params, ...changes })) {
      if (typeof value === "string" && value) next.set(key, value);
    }
    const query = next.toString();
    return query ? `/projects?${query}` : "/projects";
  }

  return (
    <div>
      <PageHeader
        title="案件管理"
        action={
          <Link href="/projects/new" className={primaryButtonClass}>
            ＋ 新規案件
          </Link>
        }
      />

      <nav aria-label="案件の表示切り替え" className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {PROJECT_VIEWS.map((v) => {
          const count = matched.filter((p) => v.match(p, today)).length;
          const current = v.value === view.value;
          return (
            <Link
              key={v.value}
              href={urlWith({ view: v.value === "all" ? undefined : v.value })}
              aria-current={current ? "true" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${
                current
                  ? "border-slate-900 bg-slate-900 text-white"
                  : v.value === "overdue" && count > 0
                    ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {v.label} <span className="tabular-nums">{count}</span>
            </Link>
          );
        })}
      </nav>

      <FilterForm
        action="/projects"
        search={{ name: "q", value: q ?? "", placeholder: "コード・案件名・クライアント" }}
        hidden={{ view: params.view, sort }}
        clearHref={
          hasFilter
            ? urlWith({
                q: undefined,
                status: undefined,
                client: undefined,
                invoice: undefined,
                revenue_month: undefined,
                payment_month: undefined,
              })
            : undefined
        }
        filters={[
          { name: "status", label: "ステータス", value: status ?? "", options: [ALL, ...PROJECT_STATUSES] },
          {
            name: "client",
            label: "クライアント",
            value: client ?? "",
            options: [ALL, ...clients.map((c) => ({ value: c, label: clientLabel(c) }))],
          },
          {
            name: "invoice",
            label: "請求書",
            value: invoice ?? "",
            options: [ALL, { value: "sent", label: "送付済" }, { value: "not_sent", label: "未送付" }],
          },
          {
            name: "revenue_month",
            label: "売上月",
            value: revenue_month ?? "",
            options: [ALL, ...monthOptions(allProjects.map((p) => p.revenue_month))],
          },
          {
            name: "payment_month",
            label: "入金月",
            value: payment_month ?? "",
            options: [ALL, ...monthOptions(allProjects.map((p) => p.payment_month))],
          },
        ]}
      />

      <p className="mt-4 text-sm text-slate-600">
        {projects.length}件 ／ 売上合計（税抜） {formatYen(total)}
      </p>

      {projects.length === 0 ? (
        <p className="mt-8 text-center text-sm text-slate-500">該当する案件がありません。</p>
      ) : (
        <>
          <ul className="mt-2 space-y-3 lg:hidden">
            {projects.map((p) => (
              <li key={p.id} className="rounded-lg border border-slate-200 p-4 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <ProjectTitle project={p} />
                  <StatusBadge project={p} />
                </div>
                <p className="mt-2 text-lg font-semibold tabular-nums text-slate-900">
                  {formatYen(p.revenue_excl_tax)}
                  <span className="ml-1 text-xs font-normal text-slate-500">税抜</span>
                </p>
                <FinalRevenue project={p} />
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-slate-700">
                  <div className="flex gap-2">
                    <dt className="text-slate-500">売上月</dt>
                    <dd>{formatMonth(p.revenue_month)}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-slate-500">入金月</dt>
                    <dd>{formatMonth(p.payment_month)}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-slate-500">請求書</span>
                  <InvoiceBadge project={p} />
                  <span className="text-slate-500">着金</span>
                  <PaymentBadge project={p} today={today} />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="flex items-center gap-2 text-slate-600">
                    <SplitToggle project={p} /> 分配
                  </span>
                  <RowActions project={p} />
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-2 hidden overflow-x-auto rounded-lg border border-slate-200 lg:block">
            <table className="min-w-full text-sm">
              <thead>
                <tr className={theadRowClass}>
                  <th className={thClass}>
                    <Link
                      href={urlWith({ sort: sort === "code_asc" ? "code_desc" : "code_asc" })}
                      className="hover:text-slate-900"
                    >
                      案件（コード順 {sort === "code_asc" ? "▲" : sort === "code_desc" ? "▼" : "↕"}）
                    </Link>
                  </th>
                  <th className={thClass}>
                    <Link
                      href={urlWith({ sort: sort === "status_active" ? undefined : "status_active" })}
                      className="hover:text-slate-900"
                    >
                      ステータス {sort === "status_active" ? "▲" : "↕"}
                    </Link>
                  </th>
                  <th className={`${thClass} text-right`}>売上（税抜）</th>
                  <th className={thClass}>売上月</th>
                  <th className={thClass}>入金月</th>
                  <th className={thClass}>請求書</th>
                  <th className={thClass}>着金</th>
                  <th className={thClass}>分配</th>
                  <th className={thClass}>操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="min-w-56 px-3 py-2.5">
                      <ProjectTitle project={p} />
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge project={p} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-900">
                      {formatYen(p.revenue_excl_tax)}
                      <FinalRevenue project={p} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {formatMonth(p.revenue_month)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {formatMonth(p.payment_month)}
                    </td>
                    <td className="px-3 py-2.5">
                      <InvoiceBadge project={p} />
                    </td>
                    <td className="px-3 py-2.5">
                      <PaymentBadge project={p} today={today} />
                    </td>
                    <td className="px-3 py-2.5">
                      <SplitToggle project={p} />
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions project={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function ProjectTitle({ project: p }: { project: Project }) {
  return (
    <div className="min-w-0">
      <Link href={`/projects/${p.id}`} className="font-medium text-slate-900 hover:underline">
        {p.name ?? "（案件名なし）"}
      </Link>
      <p className="mt-0.5 text-xs text-slate-500">
        {p.code} ・ {clientLabel(p.client_name)}
      </p>
      {p.next_action && <p className="mt-1 text-xs text-slate-700">次: {p.next_action}</p>}
    </div>
  );
}

function StatusBadge({ project: p }: { project: Project }) {
  return (
    <span
      className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClass(p.status)}`}
    >
      {statusLabel(p.status)}
    </span>
  );
}

function FinalRevenue({ project: p }: { project: Project }) {
  if (!p.final_revenue) return null;
  return (
    <p className="text-xs tabular-nums text-slate-500">最終売上 {formatYen(p.final_revenue)}</p>
  );
}

function InvoiceBadge({ project: p }: { project: Project }) {
  if (p.invoice_status === "sent") return <Badge tone="green">送付済</Badge>;
  return (
    <Badge tone={p.status === "delivered" ? "amber" : "gray"}>未送付</Badge>
  );
}

function PaymentBadge({ project: p, today }: { project: Project; today: string }) {
  if (p.payment_status === "paid") return <Badge tone="green">着金済</Badge>;
  if (isOverdue(p, today)) return <Badge tone="red">入金遅れ</Badge>;
  return <Badge tone="gray">未着金</Badge>;
}

function SplitToggle({ project: p }: { project: Project }) {
  return (
    <form action={toggleSplitDone} className="inline-flex">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="is_split_done" value={String(p.is_split_done)} />
      <button
        type="submit"
        role="checkbox"
        aria-checked={p.is_split_done}
        aria-label={`${p.code} の分配`}
        title={p.is_split_done ? "分配済み（押すと未分配に戻す）" : "未分配（押すと分配済みにする）"}
        className={`inline-flex h-6 w-6 items-center justify-center rounded border ${
          p.is_split_done
            ? "border-emerald-600 bg-emerald-600 text-white"
            : "border-slate-400 bg-white hover:border-slate-600"
        }`}
      >
        {p.is_split_done ? "✓" : ""}
      </button>
    </form>
  );
}

function RowActions({ project: p }: { project: Project }) {
  return (
    <div className="flex items-center gap-3 whitespace-nowrap">
      <Link href={`/projects/${p.id}`} className="text-slate-700 hover:underline">
        編集
      </Link>
      <Link href={`/invoice/${p.id}`} className="text-slate-700 hover:underline" target="_blank">
        請求書
      </Link>
      <DeleteButton
        action={deleteProject}
        id={p.id}
        confirmMessage={`「${p.name ?? p.code}」を本当に削除しますか？`}
      />
    </div>
  );
}
