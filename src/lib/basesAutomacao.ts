// Cliente da Edge Function bases-automacao: rodar a checagem de bases na hora (workflow_dispatch
// no GitHub) e ler/salvar os horários das rodadas diárias. O token do GitHub fica só no backend.

import { supabase } from "@/integrations/supabase/client";

export interface AgendaBases {
  hora: number; // primeiro horário (compatibilidade)
  /** Horários de Brasília (0-23), em ordem; de 1 a MAX_HORARIOS. */
  horas: number[];
  ativa: boolean;
  atualizado_em: string | null;
}

export interface ExecucaoBases {
  id: number;
  status: string; // queued | in_progress | completed | ...
  conclusion: string | null; // success | failure | cancelled | ...
  created_at: string;
  html_url: string;
}

export interface EstadoAutomacao {
  agenda: AgendaBases;
  execucao: ExecucaoBases | null; // última rodada disparada pelo botão
}

export const execucaoAtiva = (e: ExecucaoBases | null | undefined) => !!e && e.status !== "completed";

export const formatarHora = (hora: number) => `${String(hora).padStart(2, "0")}:00`;

export const MAX_HORARIOS = 4;

/** Horários da agenda; a função antiga só devolvia `hora`. */
export const horasDaAgenda = (a: Pick<AgendaBases, "hora"> & { horas?: number[] | null }) =>
  a.horas && a.horas.length ? [...a.horas].sort((x, y) => x - y) : [a.hora];

/** [8] → "08:00"; [8, 14] → "08:00 e 14:00"; [8, 12, 18] → "08:00, 12:00 e 18:00". */
export function formatarHoras(horas: number[]): string {
  const t = [...horas].sort((a, b) => a - b).map(formatarHora);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t[0] ?? "";
}

async function chamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("bases-automacao", { body });
  if (error) {
    let message = error.message;
    if ("context" in error && error.context instanceof Response) {
      try {
        message = (await error.context.json()).error || message;
      } catch {
        /* resposta sem JSON */
      }
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const lerEstadoAutomacao = () => chamar<EstadoAutomacao>({ action: "estado" });
export const rodarAutomacao = () => chamar<{ ok: true }>({ action: "rodar" });
export const salvarAgenda = (horas: number[], ativa: boolean) =>
  chamar<{ agenda: AgendaBases }>({ action: "salvar_agenda", horas: [...horas].sort((a, b) => a - b), hora: Math.min(...horas), ativa });
