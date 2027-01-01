"use server";

import { createClient } from "@/lib/supabase/server";
import { NEW_BUSINESS } from "@/lib/types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function toDate(v: string | null): string | null {
  if (!v) return null;
  return v.length === 7 ? `${v}-01` : v;
}

export type ActionState = { error?: string } | undefined;

/**
 * 選ばれた事業の ID を返す。「新しい事業を追加」なら事業を登録してその ID を返す。
 * 同じ名前の事業があれば使い回すので、案件の保存に失敗してやり直しても重複しない
 */
async function resolveBusinessId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  formData: FormData,
): Promise<{ id: string | null } | { error: string }> {
  const selected = (formData.get("business_id") as string) || null;
  if (selected !== NEW_BUSINESS) return { id: selected };

  const name = ((formData.get("new_business_name") as string) || "").trim();
  if (!name) return { error: "新しい事業の名前を入力してください" };

  const { data, error } = await supabase.from("businesses").select("id, name, sort_order");
  if (error) return { error: error.message };
  const normalize = (v: string) => v.normalize("NFKC").toLowerCase().replace(/\s/g, "");
  const existing = data.find((b) => normalize(b.name) === normalize(name));
  if (existing) return { id: existing.id };

  const { data: created, error: insertError } = await supabase
    .from("businesses")
    .insert({ name, sort_order: Math.max(0, ...data.map((b) => b.sort_order)) + 1 })
    .select("id")
    .single();
  if (insertError) return { error: `事業を追加できませんでした: ${insertError.message}` };
  return { id: created.id };
}

export async function createProject(formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "ログインしてください" };

  const code = `PRJ-${formData.get("code_number") as string}`;
  const splitIds = formData.getAll("split_member_ids") as string[];
  const business = await resolveBusinessId(supabase, formData);
  if ("error" in business) return business;

  const { error } = await supabase.from("projects").insert({
    code,
    name: (formData.get("name") as string) || null,
    client_name: formData.get("client_name") as string,
    business_id: business.id,
    summary: (formData.get("summary") as string) || null,
    revenue_excl_tax: Number(formData.get("revenue_excl_tax")) || 0,
    revenue_incl_tax: Number(formData.get("revenue_incl_tax")) || 0,
    final_revenue: Number(formData.get("final_revenue")) || 0,
    revenue_month: toDate((formData.get("revenue_month") as string) || null),
    payment_month: toDate((formData.get("payment_month") as string) || null),
    status: (formData.get("status") as string) || "won",
    invoice_status: (formData.get("invoice_status") as string) || "not_sent",
    payment_status: (formData.get("payment_status") as string) || "unpaid",
    split_member_ids: splitIds.length > 0 ? splitIds : null,
    next_action: (formData.get("next_action") as string) || null,
    notes: (formData.get("notes") as string) || null,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: `案件コード ${code} は既に使われています` };
    }
    return { error: error.message };
  }
  revalidatePath("/projects");
  redirect("/projects");
}

export async function updateProject(formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "ログインしてください" };

  const id = formData.get("id") as string;
  const code = `PRJ-${formData.get("code_number") as string}`;
  const splitIds = formData.getAll("split_member_ids") as string[];
  const business = await resolveBusinessId(supabase, formData);
  if ("error" in business) return business;

  const { error } = await supabase
    .from("projects")
    .update({
      code,
      name: (formData.get("name") as string) || null,
      client_name: formData.get("client_name") as string,
      business_id: business.id,
      summary: (formData.get("summary") as string) || null,
      revenue_excl_tax: Number(formData.get("revenue_excl_tax")) || 0,
      revenue_incl_tax: Number(formData.get("revenue_incl_tax")) || 0,
      final_revenue: Number(formData.get("final_revenue")) || 0,
      revenue_month: toDate((formData.get("revenue_month") as string) || null),
      payment_month: toDate((formData.get("payment_month") as string) || null),
      status: (formData.get("status") as string) || "won",
      invoice_status: (formData.get("invoice_status") as string) || "not_sent",
      payment_status: (formData.get("payment_status") as string) || "unpaid",
      split_member_ids: splitIds.length > 0 ? splitIds : null,
      next_action: (formData.get("next_action") as string) || null,
      notes: (formData.get("notes") as string) || null,
    })
    .eq("id", id);

  if (error) {
    if (error.code === "23505") {
      return { error: `案件コード ${code} は既に使われています` };
    }
    return { error: error.message };
  }
  revalidatePath("/projects");
  redirect("/projects");
}

export async function toggleSplitDone(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const id = formData.get("id") as string;
  const current = formData.get("is_split_done") === "true";
  const { error } = await supabase
    .from("projects")
    .update({ is_split_done: !current })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/projects");
}

export async function deleteProject(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const id = formData.get("id") as string;
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/projects");
}
