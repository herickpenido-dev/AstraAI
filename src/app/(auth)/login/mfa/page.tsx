import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { AuthForm } from "@/components/auth-form";
import { logout, verifyMfa } from "../../actions";

export const metadata = { title: "Verificação" };

export default async function MfaPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.totpEnabled) redirect("/setup/mfa");
  if (s.session.mfaVerified) redirect("/");

  return (
    <>
      <h1 className="text-lg font-bold">Verificação em duas etapas</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Digite o código de 6 dígitos do seu aplicativo autenticador.</p>
      <AuthForm
        action={verifyMfa}
        submit="Verificar"
        fields={[
          {
            name: "code",
            label: "Código",
            inputMode: "numeric",
            autoComplete: "one-time-code",
            maxLength: 7,
            placeholder: "000000",
            autoFocus: true,
          },
        ]}
      />
      <form action={logout} className="mt-4 text-center">
        <button className="text-xs text-faint underline">Usar outra conta</button>
      </form>
    </>
  );
}
