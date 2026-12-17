import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { Download } from "lucide-react";
import { db, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { sha256 } from "@/lib/auth/crypto";
import { getSettings } from "@/lib/settings";
import { availableModels } from "@/lib/ai/registry";
import { PRICING } from "@/lib/ai/pricing";
import { PageHeader, PageShell } from "@/components/page-header";
import { ActionForm } from "@/components/form-bits";
import { deleteAccount, revokeOtherSessions, saveSettings } from "../actions";

export const metadata = { title: "Configurações" };

export default async function SettingsPage() {
  const user = await requireUser();
  const s = await getSettings(user.id);
  const models = availableModels();
  const sessions = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.userId, user.id))
    .orderBy(desc(schema.sessions.createdAt));
  const current = sha256((await cookies()).get("astra_session")?.value ?? "");

  return (
    <PageShell narrow>
      <PageHeader title="Configurações" subtitle="Perfil, comportamento da Astra, orçamento, segurança e seus dados." />

      <ActionForm action={saveSettings} submit="Salvar configurações" className="space-y-6">
        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">Perfil</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome" name="displayName" value={s.displayName} placeholder="Seu nome" />
            <Field label="Como a Astra deve chamar você" name="preferredAddress" value={s.preferredAddress} placeholder="Ex.: Pr. Herick" />
          </div>
          <Field label="Fuso horário (IANA)" name="timezone" value={s.timezone} />
          <div>
            <label className="label" htmlFor="about">Sobre você</label>
            <textarea id="about" name="about" rows={5} defaultValue={s.about} className="input"
              placeholder="Profissão, família, rotina, objetivos, áreas de interesse. Fica separado do código e é usado como contexto." />
          </div>
          <div>
            <label className="label" htmlFor="personaNotes">Preferências de comunicação</label>
            <textarea id="personaNotes" name="personaNotes" rows={3} defaultValue={s.personaNotes} className="input"
              placeholder="Ex.: conclusão primeiro, tabelas comparativas, humor leve, sem elogios artificiais." />
          </div>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="sabbathMode" defaultChecked={s.sabbathMode} className="accent-electric" />
            Respeitar o sábado bíblico (sexta ao pôr do sol → sábado ao pôr do sol)
          </label>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">Inteligência</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="defaultModel">Modelo padrão</label>
              <select id="defaultModel" name="defaultModel" defaultValue={s.defaultModel} className="input">
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                    {PRICING[m.id] && PRICING[m.id].input > 0 ? ` — US$ ${PRICING[m.id].input}/${PRICING[m.id].output} por 1M tokens` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="effort">Profundidade de raciocínio</label>
              <select id="effort" name="effort" defaultValue={s.effort} className="input">
                <option value="low">Baixa — mais rápida e barata</option>
                <option value="medium">Média — equilíbrio (recomendado)</option>
                <option value="high">Alta — análises complexas</option>
              </select>
            </div>
          </div>
          <ul className="space-y-1 text-xs text-faint">
            {models.map((m) => (
              <li key={m.id}><span className="text-muted">{m.label}:</span> {m.description}</li>
            ))}
          </ul>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="font-semibold">Orçamento</h2>
          <p className="text-sm text-muted">Ao atingir um limite, a Astra pausa as chamadas pagas até o próximo período.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Limite diário (US$)" name="dailyBudgetUsd" value={s.dailyBudgetUsd} type="number" step="0.5" />
            <Field label="Limite mensal (US$)" name="monthlyBudgetUsd" value={s.monthlyBudgetUsd} type="number" step="1" />
          </div>
        </section>
      </ActionForm>

      <section className="card mt-6 space-y-4 p-5">
        <h2 className="font-semibold">Segurança</h2>
        <p className="text-sm text-muted">Conta: {user.email} · Verificação em duas etapas ativa.</p>
        <ul className="divide-y divide-line text-sm">
          {sessions.map((se) => (
            <li key={se.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate text-muted">{se.userAgent ?? "Dispositivo desconhecido"}</span>
              <span className="shrink-0 text-xs text-faint">
                {se.id === current ? <span className="text-teal">Esta sessão</span> : se.createdAt.toISOString().slice(0, 10)}
              </span>
            </li>
          ))}
        </ul>
        <form action={revokeOtherSessions}>
          <button className="btn-ghost">Encerrar as outras sessões</button>
        </form>
      </section>

      <section className="card mt-6 space-y-4 p-5">
        <h2 className="font-semibold">Seus dados (LGPD)</h2>
        <a href="/api/export" className="btn-ghost w-fit">
          <Download size={16} /> Exportar todos os dados (JSON)
        </a>
        <details className="rounded-lg border border-danger/30 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-danger">Excluir conta e todos os dados</summary>
          <p className="my-3 text-sm text-muted">
            Ação permanente: apaga perfil, conversas, memórias, projetos, custos e registros. Exporte antes se quiser guardar.
          </p>
          <ActionForm action={deleteAccount} submit="Excluir definitivamente" submitClass="btn-danger">
            <Field label="Senha" name="password" type="password" />
            <Field label='Digite "EXCLUIR"' name="confirm" />
          </ActionForm>
        </details>
      </section>
    </PageShell>
  );
}

function Field({
  label, name, value, type = "text", placeholder, step,
}: {
  label: string;
  name: string;
  value?: string;
  type?: string;
  placeholder?: string;
  step?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} step={step} defaultValue={value} placeholder={placeholder} className="input" />
    </div>
  );
}
