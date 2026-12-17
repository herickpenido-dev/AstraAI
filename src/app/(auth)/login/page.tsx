import Link from "next/link";
import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { AuthForm } from "@/components/auth-form";
import { login } from "../actions";

export const metadata = { title: "Entrar" };

export default async function LoginPage() {
  const [{ total }] = await db.select({ total: count() }).from(schema.users);
  if (total === 0) redirect("/setup");

  return (
    <>
      <h1 className="text-lg font-bold">Bem-vindo de volta</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Entre para continuar com a Astra.</p>
      <AuthForm
        action={login}
        submit="Continuar"
        fields={[
          { name: "email", label: "E-mail", type: "email", autoComplete: "username", autoFocus: true },
          { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
        ]}
      />
      <p className="mt-5 text-center text-xs text-faint">
        Primeiro acesso? <Link href="/setup" className="text-muted underline">Configurar</Link>
      </p>
    </>
  );
}
