"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type ActionState = { error?: string } | undefined;

/** 全角・半角、大文字・小文字、空白の違いだけの名前を、同じ名前とみなす */
function nameKey(name: string) {
  return name.normalize("NFKC").toLowerCase().replace(/\s/g, "");
}

/** id があれば名前を変更し、なければ追加する。案件は ID で紐付くため、名前を変えても紐付けは変わらない */
export async function saveBusiness(formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "ログインしてください" };

  const id = (formData.get("id") as string) || null;
  const name = ((formData.get("name") as string) || "").trim();
  if (!name) return { error: "事業種別の名前を入力してください" };

  const { data, error } = await supabase.from("businesses").select("id, name, sort_order");
  if (error) return { error: error.message };
  const same = data.find((b) => b.id !== id && nameKey(b.name) === nameKey(name));
  if (same) return { error: `「${same.name}」は既に登録されています` };

  const { error: saveError } = id
    ? await supabase.from("businesses").update({ name }).eq("id", id)
    : await supabase
        .from("businesses")
        .insert({ name, sort_order: Math.max(0, ...data.map((b) => b.sort_order)) + 1 });
  if (saveError) return { error: saveError.message };

  revalidatePath("/", "layout");
}
