"use client";

import { AlertCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { postLoginPath } from "@/lib/auth/access";
import { authClient } from "@/lib/auth/client";
import { isRole } from "@/lib/auth/roles";

const MESSAGES = {
  invalid: "E-mail ou senha inválidos",
  tooMany: "Muitas tentativas. Aguarde um minuto.",
  offline: "Não foi possível conectar. Verifique a internet e tente de novo.",
} as const;

export function LoginForm({ next }: { next: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    try {
      const { data, error: authError } = await authClient.signIn.email({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
      });
      if (authError) {
        setError(authError.status === 429 ? MESSAGES.tooMany : MESSAGES.invalid);
        setPending(false);
        return;
      }
      const role = data?.user && "role" in data.user ? data.user.role : null;
      router.replace(isRole(role) ? postLoginPath(role, next) : "/");
      router.refresh();
    } catch {
      setError(MESSAGES.offline);
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        {error && (
          <Alert variant="destructive" aria-live="polite">
            <AlertCircleIcon />
            <AlertTitle>{error}</AlertTitle>
          </Alert>
        )}
        <Field data-invalid={error === MESSAGES.invalid || undefined}>
          <FieldLabel htmlFor="email">E-mail</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            required
            className="h-11"
            aria-invalid={error === MESSAGES.invalid || undefined}
          />
        </Field>
        <Field data-invalid={error === MESSAGES.invalid || undefined}>
          <FieldLabel htmlFor="password">Senha</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="h-11"
            aria-invalid={error === MESSAGES.invalid || undefined}
          />
        </Field>
        <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {pending ? "Entrando…" : "Entrar"}
        </Button>
      </FieldGroup>
    </form>
  );
}
