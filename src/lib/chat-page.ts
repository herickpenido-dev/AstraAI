import "server-only";
import { availableModels, resolveModel } from "./ai/registry";

export function modelLabel(preferred: string) {
  const id = resolveModel(preferred);
  return availableModels().find((m) => m.id === id)?.label ?? "Sem provedor";
}
