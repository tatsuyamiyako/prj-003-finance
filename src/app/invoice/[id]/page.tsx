import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Project } from "@/lib/types";
import { InvoiceEditor } from "@/app/invoice/invoice-editor";

export default async function InvoicePage(
  props: { params: Promise<{ id: string }> },
) {
  const { id } = await props.params;
  const supabase = await createClient();

  const [{ data: project }, { data: expenses, error }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).single(),
    supabase
      .from("expenses")
      .select("description, amount")
      .eq("project_id", id)
      .eq("is_billable", true)
      .order("incurred_on")
      .order("created_at"),
  ]);

  if (!project) notFound();
  // 読み込めないまま開くと実費の請求漏れに気づけないため、画面を出さない
  if (error) throw new Error(error.message);

  return <InvoiceEditor project={project as Project} billableExpenses={expenses} />;
}
