// Cliente da Edge Function bases-automacao: rodar a checagem de bases na hora (workflow_dispatch
// no GitHub) e ler/salvar o horário da rodada diária. O token do GitHub fica só no backend.

import { supabase } from "@/integrations/supabase/client";

export interface AgendaBases {
  hora: number; // 0-23, horário de Brasília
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
export const salvarAgenda = (hora: number, ativa: boolean) =>
  chamar<{ agenda: AgendaBases }>({ action: "salvar_agenda", hora, ativa });
