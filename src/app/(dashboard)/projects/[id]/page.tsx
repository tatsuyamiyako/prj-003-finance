import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sortByName } from "@/lib/sort-names";
import { ProjectForm } from "../project-form";
import { updateProject } from "../actions";
import type { Business, Member, Project } from "@/lib/types";

export default async function EditProjectPage(
  props: { params: Promise<{ id: string }> },
) {
  const { id } = await props.params;
  const supabase = await createClient();

  const [{ data: project }, { data: businesses }, { data: members }] =
    await Promise.all([
      supabase.from("projects").select("*").eq("id", id).single(),
      supabase.from("businesses").select("*"),
      supabase.from("members").select("*").order("name"),
    ]);

  if (!project) notFound();

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">案件編集</h1>
      <div className="mt-5">
        <ProjectForm
          businesses={sortByName((businesses ?? []) as Business[])}
          members={(members ?? []) as Member[]}
          project={project as Project}
          action={updateProject}
        />
      </div>
    </div>
  );
}
