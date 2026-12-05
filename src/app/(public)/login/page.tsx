import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PhoenixMark } from "@/components/brand/phoenix-mark";
import { postLoginPath } from "@/lib/auth/access";
import { optionalSession } from "@/lib/auth/require-area";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar — Fenix 3D Farm" };

type LoginPageProps = { searchParams: Promise<{ next?: string | string[] }> };

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : null;

  const session = await optionalSession();
  if (session) redirect(postLoginPath(session.user.role, nextPath));

  return (
    <main className="relative isolate flex min-h-dvh flex-col px-6 pt-[max(3.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:items-center sm:justify-center sm:pt-6">
      <div aria-hidden className="layer-lines pointer-events-none absolute inset-0 -z-10" />
      <div className="flex w-full max-w-sm flex-col gap-10">
        <header className="flex items-end gap-4">
          <PhoenixMark className="print-in size-16" />
          <div className="flex flex-col">
            <h1 className="text-3xl leading-none font-extrabold tracking-tight [font-stretch:125%]">Fenix 3D</h1>
            <p className="mt-1 text-sm text-muted-foreground">Farm de impressão</p>
          </div>
        </header>

        <LoginForm next={nextPath} />

        <p className="text-sm text-muted-foreground">
          Não tem acesso? Peça ao Davi para criar a sua conta.
        </p>
      </div>
    </main>
  );
}
