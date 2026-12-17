export const LAYERS = [
  ["pessoal", "Pessoal"],
  ["conversacional", "Conversacional"],
  ["projeto", "Projeto"],
  ["financeira", "Financeira"],
  ["contextual", "Contextual"],
] as const;

export const KINDS = [
  ["fato", "Fato confirmado"],
  ["preferencia", "Preferência"],
  ["hipotese", "Hipótese"],
  ["intencao", "Intenção"],
  ["decisao", "Decisão tomada"],
] as const;

export const SENSITIVITY = [
  ["normal", "Normal"],
  ["privada", "Privada"],
  ["sensivel", "Sensível"],
  ["restrita", "Restrita (nunca enviada à IA)"],
] as const;

type MemoryDefaults = {
  id?: string;
  content?: string;
  layer?: string;
  kind?: string;
  sensitivity?: string;
  confidence?: number;
  projectId?: string | null;
  expiresAt?: Date | null;
  shareWithAi?: boolean;
  pinned?: boolean;
};

export function MemoryFields({
  d = {},
  projects,
}: {
  d?: MemoryDefaults;
  projects: { id: string; name: string }[];
}) {
  const p = d.id ?? "nova";
  return (
    <>
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <div>
        <label className="label" htmlFor={`content-${p}`}>Conteúdo</label>
        <textarea
          id={`content-${p}`}
          name="content"
          required
          rows={3}
          defaultValue={d.content}
          placeholder="Ex.: Prefiro reuniões pela manhã, antes das 11h."
          className="input"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Select id={`layer-${p}`} name="layer" label="Camada" options={LAYERS} value={d.layer ?? "pessoal"} />
        <Select id={`kind-${p}`} name="kind" label="Natureza" options={KINDS} value={d.kind ?? "fato"} />
        <Select id={`sens-${p}`} name="sensitivity" label="Sensibilidade" options={SENSITIVITY} value={d.sensitivity ?? "normal"} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={`proj-${p}`}>Projeto (opcional)</label>
          <select id={`proj-${p}`} name="projectId" defaultValue={d.projectId ?? ""} className="input">
            <option value="">— Nenhum —</option>
            {projects.map((pr) => (
              <option key={pr.id} value={pr.id}>{pr.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`conf-${p}`}>Confiança</label>
          <select id={`conf-${p}`} name="confidence" defaultValue={String(d.confidence ?? 1)} className="input">
            <option value="1">Alta (1,0)</option>
            <option value="0.8">Boa (0,8)</option>
            <option value="0.5">Média (0,5)</option>
            <option value="0.3">Baixa (0,3)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`exp-${p}`}>Validade (opcional)</label>
          <input
            id={`exp-${p}`}
            type="date"
            name="expiresAt"
            defaultValue={d.expiresAt ? d.expiresAt.toISOString().slice(0, 10) : ""}
            className="input"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-5 text-sm text-muted">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="shareWithAi" defaultChecked={d.shareWithAi ?? true} className="accent-electric" />
          Pode ser usada pela IA
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="pinned" defaultChecked={d.pinned ?? false} className="accent-violet" />
          Fixar (sempre no contexto)
        </label>
      </div>
    </>
  );
}

function Select({
  id, name, label, options, value,
}: {
  id: string;
  name: string;
  label: string;
  options: readonly (readonly [string, string])[];
  value: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value} className="input">
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </div>
  );
}
