// Lista de bases como aparece no OrçaFascio (criar composição → Passo 2 → Bases de referência),
// na mesma ordem de regiões e de bases. `fonte` liga a base à fonte lida pelo coletor
// (scripts/bases/fontes.mjs); base sem `fonte` ainda não tem automação.
// `versaoOrcafascio` é a versão que o OrçaFascio mostrava em 03/12/2026: vale até alguém
// informar outra na tela ("AAAA-MM"; a SEINFRA usa número de tabela, não mês).

import { situacaoDoItem, type Linha, type Situacao } from "@/lib/bases";

export const REGIOES = ["Nacional", "Sudeste", "Nordeste", "Centro-Oeste", "Norte", "Sul"] as const;
export type Regiao = (typeof REGIOES)[number];

export interface BaseCatalogo {
  regiao: Regiao;
  nome: string;
  local: string;
  versaoOrcafascio: string;
  fonte?: { id: string; chave?: string };
  /** A versão é o número da tabela ("028"), não um mês: a SEINFRA-CE. O coletor manda o
   * número no rótulo ("Tabela 028") e o mês do início da vigência como referência. */
  versaoPorTabela?: boolean;
}

export const CATALOGO: BaseCatalogo[] = [
  { regiao: "Nacional", nome: "SINAPI", local: "São Paulo - SP", versaoOrcafascio: "2026-03" }, // CAIXA nega (403) a automação: conferência manual
  { regiao: "Nacional", nome: "SICRO3", local: "São Paulo - SP", versaoOrcafascio: "2026-07", fonte: { id: "sicro-sudeste", chave: "SP" } },
  { regiao: "Nacional", nome: "SBC", local: "SPO - São Paulo - SP", versaoOrcafascio: "2026-10", fonte: { id: "sbc" } },

  { regiao: "Sudeste", nome: "SETOP", local: "Central - MG", versaoOrcafascio: "2025-10" },
  { regiao: "Sudeste", nome: "IOPES", local: "Espírito Santo - ES", versaoOrcafascio: "2025-12", fonte: { id: "iopes" } },
  { regiao: "Sudeste", nome: "SIURB", local: "São Paulo - SP", versaoOrcafascio: "2026-01", fonte: { id: "siurb", chave: "edif" } },
  { regiao: "Sudeste", nome: "SIURB INFRA", local: "São Paulo - SP", versaoOrcafascio: "2026-01", fonte: { id: "siurb", chave: "infra" } },
  { regiao: "Sudeste", nome: "SUDECAP", local: "Minas Gerais - MG", versaoOrcafascio: "2026-04", fonte: { id: "sudecap" } },
  { regiao: "Sudeste", nome: "CPOS", local: "São Paulo - SP", versaoOrcafascio: "2025-09", fonte: { id: "cdhu" } },
  { regiao: "Sudeste", nome: "FDE", local: "São Paulo - SP", versaoOrcafascio: "2026-01" },
  { regiao: "Sudeste", nome: "DERSP", local: "São Paulo - SP", versaoOrcafascio: "2026-01", fonte: { id: "dersp" } },
  { regiao: "Sudeste", nome: "EMOP", local: "Rio de Janeiro - RJ", versaoOrcafascio: "2026-03" },
  { regiao: "Sudeste", nome: "SCO", local: "Rio de Janeiro - RJ", versaoOrcafascio: "2025-11", fonte: { id: "sco-rio" } },

  { regiao: "Nordeste", nome: "ORSE", local: "Sergipe - SE", versaoOrcafascio: "2025-12", fonte: { id: "orse" } },
  { regiao: "Nordeste", nome: "SEINFRA", local: "Ceará - CE", versaoOrcafascio: "028", fonte: { id: "seinfra" }, versaoPorTabela: true },
  { regiao: "Nordeste", nome: "CAEMA", local: "Maranhão - MA", versaoOrcafascio: "2019-12" },
  { regiao: "Nordeste", nome: "EMBASA", local: "Bahia - BA", versaoOrcafascio: "2025-06", fonte: { id: "embasa" } },
  { regiao: "Nordeste", nome: "CAERN", local: "Rio Grande do Norte - RN", versaoOrcafascio: "2026-01", fonte: { id: "caern" } },
  { regiao: "Nordeste", nome: "COMPESA", local: "Pernambuco - PE", versaoOrcafascio: "2024-07", fonte: { id: "compesa" } },

  { regiao: "Centro-Oeste", nome: "AGESUL", local: "Mato Grosso do Sul - MS", versaoOrcafascio: "2026-01", fonte: { id: "agesul" } },
  { regiao: "Centro-Oeste", nome: "AGETOP CIVIL", local: "Goiás - GO", versaoOrcafascio: "2025-12", fonte: { id: "goinfra-civil" } },
  { regiao: "Centro-Oeste", nome: "AGETOP RODOVIARIA", local: "Goiás - GO", versaoOrcafascio: "2025-12", fonte: { id: "goinfra-rodoviaria" } },

  { regiao: "Norte", nome: "SEDOP", local: "Pará - PA", versaoOrcafascio: "2026-03", fonte: { id: "sedop" } },

  { regiao: "Sul", nome: "DERPR", local: "Paraná - PR", versaoOrcafascio: "2025-08", fonte: { id: "derpr" } },
];

export interface LinhaCatalogo {
  base: BaseCatalogo;
  /** Linha da fonte monitorada; null quando a base ainda não tem automação. */
  linha: Linha | null;
  situacao: Situacao | "sem_automacao";
  /** Versão no OrçaFascio: a informada na tela ou, se ninguém informou, a do catálogo. */
  versaoOrcafascio: string | null;
  versaoDoCatalogo: boolean;
}

/** Junta o catálogo com as linhas do coletor. Fonte desativada ou não cadastrada conta como sem automação. */
export function montarCatalogo(linhas: Linha[], catalogo: BaseCatalogo[] = CATALOGO): LinhaCatalogo[] {
  return catalogo.map((base) => {
    const daFonte = base.fonte ? linhas.filter((l) => l.fonte.id === base.fonte!.id) : [];
    const linha = daFonte.find((l) => l.chave === (base.fonte?.chave ?? "")) ?? daFonte.find((l) => !l.item) ?? null;
    if (!linha) {
      return { base, linha: null, situacao: "sem_automacao", versaoOrcafascio: base.versaoOrcafascio, versaoDoCatalogo: true };
    }
    const informada = linha.item?.versao_orcafascio ?? null;
    if (base.versaoPorTabela && linha.item) return porTabela(base, linha, informada);
    const doCatalogo = !informada && /^\d{4}-\d{2}$/.test(base.versaoOrcafascio);
    const versao = informada ?? (doCatalogo ? base.versaoOrcafascio : null);
    const situacao = linha.item ? situacaoDoItem({ ...linha.item, versao_orcafascio: versao }) : linha.situacao;
    return { base, linha, situacao, versaoOrcafascio: versao, versaoDoCatalogo: doCatalogo };
  });
}

/** "Tabela 028" → "028". */
export const numeroDaTabela = (rotulo: string | null | undefined) => rotulo?.match(/Tabela\s+(\S+)/i)?.[1] ?? null;

/**
 * Base versionada por número de tabela. Sem versão informada na tela, compara o número do
 * catálogo com o lido. Informada (pelo "Marcar como importada", que grava a referência),
 * compara pela referência e mostra o número da tabela quando é a mesma.
 */
function porTabela(base: BaseCatalogo, linha: Linha, informada: string | null): LinhaCatalogo {
  const item = linha.item!;
  const lida = numeroDaTabela(item.rotulo);
  if (!informada) {
    return {
      base, linha, versaoOrcafascio: base.versaoOrcafascio, versaoDoCatalogo: true,
      situacao: lida === base.versaoOrcafascio ? "em_dia" : "nova_versao",
    };
  }
  return {
    base, linha, versaoDoCatalogo: false,
    versaoOrcafascio: informada === item.referencia && lida ? lida : informada,
    situacao: situacaoDoItem(item),
  };
}
