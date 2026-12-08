// Regras da aba "Bases": juntar fontes, itens e checagens e decidir o que mostrar em cada linha.
// A versão no OrçaFascio é guardada como mês de referência "AAAA-MM", igual à versão publicada,
// para que a comparação seja exata.

import type { Tables } from "@/integrations/supabase/types";

export type Fonte = Pick<Tables<"bases_fontes">, "id" | "nome" | "url" | "ativa">;
export type Item = Tables<"bases_itens">;
export type Checagem = Pick<
  Tables<"bases_checagens">,
  "fonte_id" | "checado_em" | "status" | "motivo" | "tipo_falha" | "conferencia_manual"
>;

/** Checagem diária roda às 08:00; acima disso o agendamento provavelmente parou. */
export const LIMITE_ATRASO_HORAS = 36;
/** Fonte sem leitura boa há mais que isso merece conferência manual. */
export const LIMITE_SEM_LEITURA_DIAS = 3;

export type Situacao =
  | "nao_informada" // ninguém informou a versão no OrçaFascio
  | "nova_versao" // saiu mês mais novo que o do OrçaFascio
  | "republicada" // mesmo mês, mas o site mudou depois que a versão foi informada
  | "em_dia"
  | "sem_leitura"; // o coletor nunca leu essa base

export interface Linha {
  fonte: Fonte;
  chave: string;
  item: Item | null;
  ultimaChecagem: Checagem | null;
  situacao: Situacao;
  semLeituraBoaHaDias: number | null;
}

const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export type FormatoMes = "nome" | "numero";

/** "2026-07" → "jul/2026" (nome) ou "07/2026" (numero). */
export function formatarReferencia(ref: string | null | undefined, formato: FormatoMes = "nome"): string {
  const m = ref?.match(/^(\d{4})-(\d{2})$/);
  if (!m) return ref || "—";
  return formato === "numero" ? `${m[2]}/${m[1]}` : `${NOMES_MES[Number(m[2]) - 1]}/${m[1]}`;
}

/**
 * Rótulo da última versão publicada no formato escolhido na tela. Rótulos que começam por
 * "Mês/AAAA" ("Agosto/2026 (tabelas 348, 349)") viram "08/2026 (tabelas 348, 349)" no formato
 * número; os outros ("Boletim 203", "Tabela 028") ficam como vieram da fonte.
 */
export function formatarRotulo(rotulo: string | null | undefined, ref: string | null | undefined, formato: FormatoMes = "nome"): string {
  if (!rotulo) return formatarReferencia(ref, formato);
  if (formato === "nome") return rotulo;
  const m = rotulo.match(/^\s*([A-Za-zÀ-ÿ]+)\.?\s*\/\s*(\d{4})(.*)$/s);
  if (!m) return rotulo;
  const chave = m[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().slice(0, 3);
  const mes = NOMES_MES.indexOf(chave);
  return mes < 0 ? rotulo : `${String(mes + 1).padStart(2, "0")}/${m[2]}${m[3]}`;
}

/** "2026-09-08" → "08/09/2026"; "2026-11" → "nov/2026". */
export function formatarDataPublicacao(valor: string | null | undefined): string {
  if (!valor) return "—";
  const d = valor.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (d) return `${d[3]}/${d[2]}/${d[1]}`;
  return formatarReferencia(valor);
}

export function situacaoDoItem(item: Item | null): Situacao {
  if (!item?.referencia) return "sem_leitura";
  const oficial = item.versao_orcafascio;
  if (!oficial) return "nao_informada";
  if (oficial < item.referencia) return "nova_versao";
  if (
    oficial === item.referencia &&
    item.detectado_em &&
    item.versao_orcafascio_atualizada_em &&
    item.detectado_em > item.versao_orcafascio_atualizada_em
  ) {
    return "republicada";
  }
  return "em_dia";
}

/**
 * Marca "sendo atualizada": alguém começou a importar a versão nova no OrçaFascio. Só vale enquanto
 * a base tem pendência (nova versão ou republicada); marcar como importada limpa a marca.
 */
export function emAtualizacao(item: Item | null, situacao: Situacao | "sem_automacao"): { desde: string; referencia: string | null } | null {
  if (!item?.em_atualizacao_desde) return null;
  if (situacao !== "nova_versao" && situacao !== "republicada") return null;
  return { desde: item.em_atualizacao_desde, referencia: item.em_atualizacao_referencia };
}

/** Uma linha por item (no SICRO, uma por estado); fonte sem item ainda aparece, como "sem leitura". */
export function montarLinhas(fontes: Fonte[], itens: Item[], checagens: Checagem[], agora = new Date()): Linha[] {
  const ultimaPorFonte = new Map<string, Checagem>();
  for (const c of checagens) {
    const atual = ultimaPorFonte.get(c.fonte_id);
    if (!atual || c.checado_em > atual.checado_em) ultimaPorFonte.set(c.fonte_id, c);
  }

  const linhas: Linha[] = [];
  for (const fonte of fontes.filter((f) => f.ativa)) {
    const daFonte = itens.filter((i) => i.fonte_id === fonte.id).sort((a, b) => a.chave.localeCompare(b.chave));
    const ultimaChecagem = ultimaPorFonte.get(fonte.id) ?? null;
    const lista = daFonte.length ? daFonte : [null];
    for (const item of lista) {
      const leitura = item?.ultima_leitura_ok_em ? new Date(item.ultima_leitura_ok_em) : null;
      const dias = leitura ? Math.floor((agora.getTime() - leitura.getTime()) / 86_400_000) : null;
      linhas.push({
        fonte,
        chave: item?.chave ?? "",
        item,
        ultimaChecagem,
        situacao: situacaoDoItem(item),
        semLeituraBoaHaDias: dias !== null && dias > LIMITE_SEM_LEITURA_DIAS ? dias : null,
      });
    }
  }
  return linhas;
}

/** Data da checagem mais recente de qualquer fonte, ou null se nunca houve. */
export function ultimaExecucao(checagens: Checagem[]): string | null {
  return checagens.reduce<string | null>((max, c) => (!max || c.checado_em > max ? c.checado_em : max), null);
}

/**
 * Atraso da checagem diária. O GitHub desativa agendamentos de repositórios públicos
 * após 60 dias sem atividade, e isso não avisa ninguém: a aba precisa avisar.
 */
export function checagemAtrasada(ultima: string | null, agora = new Date()): boolean {
  if (!ultima) return true;
  return agora.getTime() - new Date(ultima).getTime() > LIMITE_ATRASO_HORAS * 3_600_000;
}
