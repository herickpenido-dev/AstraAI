"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";

type State = { error?: string; ok?: string } | undefined;

/** Formulário com retorno de erro/sucesso para Server Actions. */
export function ActionForm({
  action,
  children,
  submit,
  className = "space-y-4",
  resetOnSuccess = false,
  submitClass = "btn-primary",
}: {
  action: (state: State, form: FormData) => Promise<State>;
  children: React.ReactNode;
  submit: string;
  className?: string;
  resetOnSuccess?: boolean;
  submitClass?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      // Envio manual: preserva o que foi digitado quando a ação devolve erro.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Salvando…" : submit}
        </button>
        {state?.error && (
          <span role="alert" className="text-sm text-danger">
            {state.error}
          </span>
        )}
        {state?.ok && (
          <span role="status" className="text-sm text-teal">
            {state.ok}
          </span>
        )}
      </div>
    </form>
  );
}

/** Botão de envio que pede confirmação antes de uma ação destrutiva. */
export function ConfirmButton({
  children,
  message,
  className = "btn-danger",
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
