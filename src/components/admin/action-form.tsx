"use client";

import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

type Result = { ok: true; redirectTo?: string; message?: string } | { ok: false; error: string } | null;
type Action = (prev: unknown, form: FormData) => Promise<Result>;

/**
 * Form bound to an admin server action: shows the pt-BR error or success
 * message, follows `redirectTo`, and resets itself after success if asked.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  children,
  resetOnSuccess,
  variant = "default",
  className,
  confirm,
}: {
  action: Action;
  submitLabel: string;
  pendingLabel?: string;
  children?: React.ReactNode;
  resetOnSuccess?: boolean;
  variant?: "default" | "outline" | "destructive" | "secondary";
  className?: string;
  confirm?: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<Result, FormData>(action as never, null);

  useEffect(() => {
    if (!state?.ok) return;
    if (state.redirectTo) router.push(state.redirectTo);
    else if (resetOnSuccess) formRef.current?.reset();
  }, [state, router, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className={cn("flex flex-col gap-4", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {state && !state.ok && (
        <Alert variant="destructive" aria-live="polite" role="alert">
          <AlertCircleIcon />
          <AlertTitle>{state.error}</AlertTitle>
        </Alert>
      )}
      {state?.ok && state.message && (
        <Alert aria-live="polite" role="status">
          <CheckCircle2Icon />
          <AlertTitle>{state.message}</AlertTitle>
        </Alert>
      )}
      {children}
      <Button type="submit" size="lg" variant={variant} className="h-11 w-full sm:w-fit" disabled={pending}>
        {pending && <Spinner data-icon="inline-start" />}
        {pending ? (pendingLabel ?? "Salvando…") : submitLabel}
      </Button>
    </form>
  );
}
