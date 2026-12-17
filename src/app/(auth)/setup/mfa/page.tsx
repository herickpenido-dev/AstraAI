import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { decrypt, encrypt } from "@/lib/auth/crypto";
import { newTotpSecret, totpUri } from "@/lib/auth/totp";
import { AuthForm } from "@/components/auth-form";
import { confirmMfaSetup } from "../../actions";

export const metadata = { title: "Ativar MFA" };

export default async function SetupMfaPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.user.totpEnabled) redirect(s.session.mfaVerified ? "/" : "/login/mfa");

  let secret: string;
  if (s.user.totpSecretEnc) {
    secret = decrypt(s.user.totpSecretEnc);
  } else {
    secret = newTotpSecret();
    await db.update(schema.users).set({ totpSecretEnc: encrypt(secret) }).where(eq(schema.users.id, s.user.id));
  }
  const qr = await QRCode.toDataURL(totpUri(secret, s.user.email), {
    margin: 1,
    width: 200,
    color: { dark: "#080D19", light: "#EAF0FA" },
  });

  return (
    <>
      <h1 className="text-lg font-bold">Ative a verificação em duas etapas</h1>
      <p className="mt-1 text-sm text-muted">
        Obrigatória. Escaneie com Google Authenticator, 1Password, Authy ou o app Senhas do iPhone.
      </p>
      <div className="my-5 flex justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="QR code para o aplicativo autenticador" width={200} height={200} className="rounded-lg" />
      </div>
      <details className="mb-5 text-xs text-muted">
        <summary className="cursor-pointer">Não consegue escanear? Digite a chave manualmente</summary>
        <code className="mt-2 block break-all rounded bg-night p-2 font-mono text-teal">{secret}</code>
      </details>
      <AuthForm
        action={confirmMfaSetup}
        submit="Ativar e entrar"
        fields={[
          {
            name: "code",
            label: "Código gerado pelo app",
            inputMode: "numeric",
            autoComplete: "one-time-code",
            maxLength: 7,
            placeholder: "000000",
          },
        ]}
      />
    </>
  );
}
