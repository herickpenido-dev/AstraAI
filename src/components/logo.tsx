import { useId } from "react";

/** Marca da Astra: estrela de quatro pontas com gradiente azul → violeta → turquesa. */
export function AstraMark({ size = 28 }: { size?: number }) {
  // ID único por instância: evita que um SVG oculto (ex.: cabeçalho mobile) "roube" o gradiente dos demais.
  const gid = `astra-g-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#437BFF" />
          <stop offset="0.55" stopColor="#8067FF" />
          <stop offset="1" stopColor="#34D6C5" />
        </linearGradient>
      </defs>
      <path d="M32 9 L36.6 27.4 L55 32 L36.6 36.6 L32 55 L27.4 36.6 L9 32 L27.4 27.4 Z" fill={`url(#${gid})`} />
      <circle cx="47" cy="17" r="3" fill="#34D6C5" />
    </svg>
  );
}

export function AstraWordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <AstraMark />
      <span className="text-[17px] font-bold tracking-tight">
        Astra<span className="text-violet">AI</span>
      </span>
    </span>
  );
}
