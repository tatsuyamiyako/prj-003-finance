"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";

type ActionResult = { error?: string } | void;

const SAVE_FAILED =
  "保存できませんでした。入力内容はこの画面に残っています。通信状況を確認し（ログインが切れている場合は別のタブでログインし直し）、もう一度お試しください。";

/** 保存アクションを実行し、失敗したらエラー文を返す（成功時は null）。redirect はそのまま通す */
export async function runSave(save: () => Promise<ActionResult>): Promise<string | null> {
  try {
    const result = await save();
    return result?.error ?? null;
  } catch (e) {
    unstable_rethrow(e);
    console.error(e);
    return SAVE_FAILED;
  }
}

export function SaveError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {message}
    </div>
  );
}

/** 保存に失敗しても入力内容を消さず、エラーを表示するフォーム */
export function SafeForm({
  action,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  className?: string;
  children: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(formData: FormData) {
    if (isPending) return;
    startTransition(async () => {
      setError(null);
      setError(await runSave(() => action(formData)));
    });
  }

  // <form action> だけに任せると、React が送信後に入力欄を初期値へ戻してしまうため自前で送信する。
  // action も渡すのは、画面の準備が整う前に送信されても入力内容が URL に載らないようにするため
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save(new FormData(e.currentTarget));
  }

  return (
    <form action={save} onSubmit={handleSubmit} aria-busy={isPending} className={className}>
      {children}
      <SaveError message={error} />
    </form>
  );
}
