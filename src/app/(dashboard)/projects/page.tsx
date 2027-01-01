import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Check,
  Columns3,
  FileText,
  List,
  Pencil,
  Plus,
  Tags,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatYen,
  formatMonth,
  monthOptions,
  STATUS_COLORS,
  PROJECT_STATUSES,
  type Project,
  clientLabel,
} from "@/lib/types";
import { PROJECT_VIEWS, isOverdue, todayInJapan } from "@/lib/project-views";
import { deleteProject, toggleSplitDone } from "./actions";
import { DeleteButton } from "../delete-button";
import { FilterForm } from "../filter-form";
import { IconLink } from "../icon-link";
import {
  Avatar,
  Badge,
  EmptyState,
  PageHeader,
  StatusBadge,
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
  thClass,
  theadRowClass,
} from "../ui";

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
  layout?: string;
};

const BOARD_STATUSES = ["won", "in_progress", "delivered", "paid", "lost"] as const;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  const { q, status, client, invoice, revenue_month, payment_month } = params;
  const sort = params.sort || "status_active";
  const view = PROJECT_VIEWS.find((v) => v.value === params.view) ?? PROJECT_VIEWS[0];
  const today = todayInJapan();
  const isBoard = params.layout === "board";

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
        // 売上月が新しい順。未定は最後
        (b.revenue_month ?? "").localeCompare(a.revenue_month ?? "") ||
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
          <div className="flex gap-2">
            <Link href="/businesses" className={secondaryButtonClass}>
              <Tags size={16} />
              事業種別
            </Link>
            <Link href="/projects/new" className={primaryButtonClass}>
              <Plus size={16} />
              新規案件
            </Link>
          </div>
        }
      />

      <nav
        aria-label="案件の表示切り替え"
        className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0"
      >
        {PROJECT_VIEWS.map((v) => {
          const count = matched.filter((p) => v.match(p, today)).length;
          const current = v.value === view.value;
          const alert = v.value === "overdue" && count > 0;
          return (
            <Link
              key={v.value}
              href={urlWith({ view: v.value === "all" ? undefined : v.value })}
              aria-current={current ? "true" : undefined}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${
                current
                  ? "bg-brand-600 text-white"
                  : "bg-white text-slate-700 ring-1 ring-slate-900/10 hover:bg-brand-50"
              }`}
            >
              {v.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                  current ? "bg-white/20" : alert ? "bg-rose-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {count}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className={`${cardClass} mt-4 p-4 sm:p-5`}>
        <FilterForm
          action="/projects"
          search={{ name: "q", value: q ?? "", placeholder: "案件名・クライアント・コード" }}
          hidden={{ view: params.view, layout: params.layout }}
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
            { name: "status", label: "ステータス", value: status ?? "", active: !!status, options: [ALL, ...PROJECT_STATUSES] },
            {
              name: "client",
              label: "クライアント",
              value: client ?? "",
              active: !!client,
              options: [ALL, ...clients.map((c) => ({ value: c, label: clientLabel(c) }))],
            },
            {
              name: "invoice",
              label: "請求書",
              value: invoice ?? "",
              active: !!invoice,
              options: [ALL, { value: "sent", label: "送付済" }, { value: "not_sent", label: "未送付" }],
            },
            {
              name: "revenue_month",
              label: "売上月",
              value: revenue_month ?? "",
              active: !!revenue_month,
              options: [ALL, ...monthOptions(allProjects.map((p) => p.revenue_month))],
            },
            {
              name: "payment_month",
              label: "入金月",
              value: payment_month ?? "",
              active: !!payment_month,
              options: [ALL, ...monthOptions(allProjects.map((p) => p.payment_month))],
            },
            {
              name: "sort",
              label: "並び順",
              value: sort,
              options: [
                { value: "status_active", label: "進行中が先・売上月順" },
                { value: "newest", label: "登録が新しい順" },
                { value: "code_desc", label: "コードが大きい順" },
                { value: "code_asc", label: "コードが小さい順" },
              ],
            },
          ]}
        />
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          <span className="text-lg font-bold tabular-nums text-slate-900">{projects.length}</span> 件
          <span className="mx-2 text-slate-300">|</span>
          売上（税抜）{" "}
          <span className="text-lg font-bold tabular-nums text-slate-900">{formatYen(total)}</span>
        </p>
        <div className="flex shrink-0 rounded-lg bg-white p-1 ring-1 ring-slate-900/10">
          {(
            [
              ["リスト", List, false],
              ["ボード", Columns3, true],
            ] as const
          ).map(([label, Icon, board]) => (
            <Link
              key={label}
              href={urlWith({ layout: board ? "board" : undefined })}
              aria-current={board === isBoard ? "true" : undefined}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${
                board === isBoard ? "bg-brand-600 font-bold text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}
        </div>
      </div>

      {projects.length === 0 ? (
        <EmptyState icon={Briefcase}>該当する案件がありません。</EmptyState>
      ) : isBoard ? (
        <Board projects={projects} today={today} />
      ) : (
        <>
          <ul className="mt-3 space-y-3 lg:hidden">
            {projects.map((p) => (
              <li key={p.id} className={`${cardClass} p-4 text-sm`}>
                <div className="flex items-start justify-between gap-3">
                  <ProjectTitle project={p} />
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-xl font-bold tabular-nums text-slate-900">
                      {formatYen(p.revenue_excl_tax)}
                    </p>
                    <FinalRevenue project={p} />
                  </div>
                  <p className="text-right text-xs text-slate-600">
                    売上 {formatMonth(p.revenue_month)}
                    <br />
                    入金 {formatMonth(p.payment_month)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <InvoiceBadge project={p} />
                  <PaymentBadge project={p} today={today} />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
                  <SplitToggle project={p} />
                  <RowActions project={p} />
                </div>
              </li>
            ))}
          </ul>

          <div className={`${cardClass} mt-3 hidden overflow-x-auto lg:block`}>
            <table className="min-w-full text-sm">
              <thead>
                <tr className={theadRowClass}>
                  <th className={thClass}>案件</th>
                  <th className={thClass}>ステータス</th>
                  <th className={`${thClass} text-right`}>売上（税抜）</th>
                  <th className={thClass}>時期</th>
                  <th className={thClass}>請求・入金</th>
                  <th className={thClass}>分配</th>
                  <th className={thClass}>操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-brand-50/60">
                    <td className="min-w-64 px-4 py-3">
                      <ProjectTitle project={p} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                      {formatYen(p.revenue_excl_tax)}
                      <FinalRevenue project={p} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      売上 {formatMonth(p.revenue_month)}
                      <br />
                      入金 {formatMonth(p.payment_month)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        <InvoiceBadge project={p} />
                        <PaymentBadge project={p} today={today} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <SplitToggle project={p} />
                    </td>
                    <td className="px-4 py-3">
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

/** ステータスごとの列に並べる表示。変更は案件の編集画面で行う */
function Board({ projects, today }: { projects: Project[]; today: string }) {
  return (
    <div className="-mx-4 mt-3 flex items-start gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
      {BOARD_STATUSES.map((status) => {
        const items = projects.filter((p) => p.status === status);
        if (status === "lost" && items.length === 0) return null;
        const sum = items.reduce((s, p) => s + Number(p.revenue_excl_tax), 0);
        return (
          <section key={status} className="w-72 shrink-0 overflow-hidden rounded-2xl bg-slate-200/60 xl:w-auto xl:min-w-0 xl:flex-1">
            <div className={`h-1.5 ${STATUS_COLORS[status].dot}`} />
            <div className="flex items-center justify-between px-3 pt-3">
              <StatusBadge status={status} />
              <span className="text-xs tabular-nums text-slate-600">
                {items.length}件 ・ {formatYen(sum)}
              </span>
            </div>
            <ul className="space-y-2.5 p-3">
              {items.map((p) => (
                <li key={p.id} className={`${cardClass} p-3.5 text-sm`}>
                  <ProjectTitle project={p} />
                  <p className="mt-2.5 text-base font-bold tabular-nums text-slate-900">
                    {formatYen(p.revenue_excl_tax)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <InvoiceBadge project={p} />
                    <PaymentBadge project={p} today={today} />
                  </div>
                </li>
              ))}
              {items.length === 0 && (
                <li className="py-6 text-center text-xs text-slate-500">案件はありません</li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function ProjectTitle({ project: p }: { project: Project }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Avatar name={p.client_name} />
      <div className="min-w-0">
        <Link href={`/projects/${p.id}`} className="font-bold text-slate-900 hover:text-brand-600">
          {p.name || "（案件名なし）"}
        </Link>
        <p className="mt-0.5 text-xs text-slate-500">
          {clientLabel(p.client_name)} ・ {p.code}
        </p>
        {p.next_action && (
          <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-1 text-xs text-brand-700">
            <ArrowRight size={12} className="shrink-0" />
            {p.next_action}
          </p>
        )}
      </div>
    </div>
  );
}

function FinalRevenue({ project: p }: { project: Project }) {
  if (!p.final_revenue) return null;
  return (
    <p className="text-xs font-normal tabular-nums text-slate-500">
      最終 {formatYen(p.final_revenue)}
    </p>
  );
}

function InvoiceBadge({ project: p }: { project: Project }) {
  if (p.invoice_status === "sent") {
    return (
      <Badge tone="green">
        <Check size={13} />
        請求済
      </Badge>
    );
  }
  return <Badge tone={p.status === "delivered" ? "amber" : "gray"}>未請求</Badge>;
}

function PaymentBadge({ project: p, today }: { project: Project; today: string }) {
  if (p.payment_status === "paid") {
    return (
      <Badge tone="green">
        <Check size={13} />
        着金済
      </Badge>
    );
  }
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
        role="switch"
        aria-checked={p.is_split_done}
        aria-label={`${p.code} の分配`}
        title={p.is_split_done ? "分配済み（押すと未分配に戻す）" : "未分配（押すと分配済みにする）"}
        className="inline-flex items-center gap-2 whitespace-nowrap py-1.5 text-xs text-slate-600"
      >
        <span
          className={`flex h-5 w-9 items-center rounded-full p-0.5 ${
            p.is_split_done ? "justify-end bg-emerald-600" : "justify-start bg-slate-300"
          }`}
        >
          <span className="h-4 w-4 rounded-full bg-white shadow" />
        </span>
        {p.is_split_done ? "分配済" : "未分配"}
      </button>
    </form>
  );
}

function RowActions({ project: p }: { project: Project }) {
  return (
    <div className="flex items-center">
      <IconLink href={`/projects/${p.id}`} label="編集" icon={Pencil} />
      <IconLink href={`/invoice/${p.id}`} label="請求書を開く" icon={FileText} newTab />
      <DeleteButton
        action={deleteProject}
        id={p.id}
        confirmMessage={`「${p.name || p.code}」を本当に削除しますか？`}
      />
    </div>
  );
}
