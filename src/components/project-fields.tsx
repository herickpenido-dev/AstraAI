export function ProjectFields({
  d = {},
}: {
  d?: { id?: string; name?: string; description?: string; instructions?: string; status?: string };
}) {
  const p = d.id ?? "novo";
  return (
    <>
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <div>
        <label className="label" htmlFor={`pname-${p}`}>Nome</label>
        <input id={`pname-${p}`} name="name" required defaultValue={d.name} className="input" placeholder="Ex.: Plano missionário 2027" />
      </div>
      <div>
        <label className="label" htmlFor={`pdesc-${p}`}>Descrição e objetivo</label>
        <textarea id={`pdesc-${p}`} name="description" rows={2} defaultValue={d.description} className="input" />
      </div>
      <div>
        <label className="label" htmlFor={`pinst-${p}`}>Instruções para a Astra neste projeto</label>
        <textarea
          id={`pinst-${p}`}
          name="instructions"
          rows={4}
          defaultValue={d.instructions}
          className="input"
          placeholder="Contexto, público, tom, restrições, prazos…"
        />
      </div>
      <div>
        <label className="label" htmlFor={`pstatus-${p}`}>Status</label>
        <select id={`pstatus-${p}`} name="status" defaultValue={d.status ?? "ativo"} className="input">
          <option value="ativo">Ativo</option>
          <option value="pausado">Pausado</option>
          <option value="concluido">Concluído</option>
        </select>
      </div>
    </>
  );
}
