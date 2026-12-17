"use client";

import { startTransition, useActionState } from "react";

type State = { error?: string } | undefined;

export interface Field {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  inputMode?: "numeric" | "text" | "email";
  maxLength?: number;
  autoFocus?: boolean;
}

export function AuthForm({
  action,
  fields,
  submit,
}: {
  action: (state: State, form: FormData) => Promise<State>;
  fields: Field[];
  submit: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      className="space-y-4"
      // Envio manual: evita que o React 19 limpe os campos quando a ação devolve erro.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {fields.map((f) => (
        <div key={f.name}>
          <label htmlFor={f.name} className="label">
            {f.label}
          </label>
          <input
            id={f.name}
            name={f.name}
            type={f.type ?? "text"}
            required
            autoComplete={f.autoComplete}
            placeholder={f.placeholder}
            inputMode={f.inputMode}
            maxLength={f.maxLength}
            autoFocus={f.autoFocus}
            className="input"
          />
        </div>
      ))}
      {state?.error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Aguarde…" : submit}
      </button>
    </form>
  );
}
