import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { AuthForm } from "@/components/auth-form";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { setupOwner } from "../actions";

export const metadata = { title: "Configuração inicial" };

export default async function SetupPage() {
  const [{ total }] = await db.select({ total: count() }).from(schema.users);
  if (total > 0) redirect("/login");

  return (
    <>
      <h1 className="text-lg font-bold">Configuração inicial</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        Crie a conta do proprietário. O token de configuração está na variável <code>SETUP_TOKEN</code> do servidor.
      </p>
      <AuthForm
        action={setupOwner}
        submit="Criar conta"
        fields={[
          { name: "token", label: "Token de configuração", type: "password", autoComplete: "off" },
          { name: "email", label: "E-mail", type: "email", autoComplete: "username" },
          {
            name: "password",
            label: `Senha (mín. ${MIN_PASSWORD_LENGTH} caracteres)`,
            type: "password",
            autoComplete: "new-password",
          },
          { name: "confirm", label: "Confirmar senha", type: "password", autoComplete: "new-password" },
        ]}
      />
    </>
  );
}
