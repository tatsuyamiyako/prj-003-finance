"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { primaryButtonClass, secondaryButtonClass } from "./ui";

const FormStateContext = createContext({ isPending: false, isDirty: false });

type ActionResult = { error?: string } | void;

const SAVE_FAILED =
  "保存できませんでした。入力内容はこの画面に残っています。通信状況を確認し（ログインが切れている場合は別のタブでログインし直し）、もう一度お試しください。";

/** 保存アクションを実行し、失敗したらエラー文を返す（成功時は null）。redirect はそのまま通す */
async function runSave(save: () => Promise<ActionResult>): Promise<string | null> {
  try {
    const result = await save();
    return result?.error ?? null;
  } catch (e) {
    unstable_rethrow(e);
    console.error(e);
    return SAVE_FAILED;
  }
}

function SaveError({ message }: { message: string | null }) {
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
  const [isDirty, setIsDirty] = useState(false);

  // 書きかけのままタブを閉じたり再読み込みしたりするときに、ブラウザの確認を出す
  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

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
    <form
      action={save}
      onSubmit={handleSubmit}
      onChange={() => setIsDirty(true)}
      aria-busy={isPending}
      className={className}
    >
      <FormStateContext value={{ isPending, isDirty }}>{children}</FormStateContext>
      <SaveError message={error} />
    </form>
  );
}

/** SafeForm の中に置く保存ボタン。保存中は押せない */
export function SubmitButton({
  label,
  className = primaryButtonClass,
  onlyWhenDirty = false,
}: {
  label: string;
  className?: string;
  /** 何か入力するまで押せなくする */
  onlyWhenDirty?: boolean;
}) {
  const { isPending, isDirty } = useContext(FormStateContext);
  return (
    <button
      type="submit"
      disabled={isPending || (onlyWhenDirty && !isDirty)}
      className={`${className} disabled:opacity-50`}
    >
      {isPending ? "保存中…" : label}
    </button>
  );
}

/** SafeForm の中に置く保存ボタンとキャンセル。保存中は押せず、書きかけなら移動前に確認する */
export function FormActions({ label, cancelHref }: { label: string; cancelHref: string }) {
  const { isDirty } = useContext(FormStateContext);
  return (
    <div className="flex gap-3">
      <SubmitButton label={label} />
      <Link
        href={cancelHref}
        className={secondaryButtonClass}
        onClick={(e) => {
          if (isDirty && !confirm("入力した内容は保存されていません。破棄して戻りますか？")) {
            e.preventDefault();
          }
        }}
      >
        キャンセル
      </Link>
    </div>
  );
}
