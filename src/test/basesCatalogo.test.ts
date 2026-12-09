import { describe, expect, it } from "vitest";
import { montarLinhas, type Item } from "@/lib/bases";
import { CATALOGO, REGIOES, montarCatalogo, type BaseCatalogo } from "@/lib/basesCatalogo";

const item = (over: Partial<Item>): Item => ({
  fonte_id: "x",
  chave: "",
  referencia: "2026-07",
  rotulo: "Julho/2026",
  publicado_em: null,
  assinatura: "abc",
  detectado_em: "2026-12-03T14:00:00Z",
  ultima_leitura_ok_em: "2026-12-03T14:00:00Z",
  versao_orcafascio: null,
  versao_orcafascio_atualizada_em: null,
  versao_orcafascio_atualizada_por: null,
  em_atualizacao_desde: null,
  em_atualizacao_por: null,
  em_atualizacao_referencia: null,
  ...over,
});

const fontes = [
  { id: "sicro-sudeste", nome: "SICRO", url: "https://s", ativa: true },
  { id: "sudecap", nome: "SUDECAP", url: "https://u", ativa: true },
];

describe("catálogo", () => {
  it("segue a ordem de regiões do OrçaFascio", () => {
    const ordem = CATALOGO.map((b) => REGIOES.indexOf(b.regiao));
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    expect(CATALOGO.filter((b) => b.fonte).map((b) => b.nome)).toEqual([
      "SINAPI", "SICRO3", "SBC", "IOPES", "SIURB", "SIURB INFRA", "SUDECAP", "CPOS", "DERSP", "SCO", "ORSE", "SEINFRA", "EMBASA", "CAERN", "COMPESA",
      "AGESUL", "AGETOP CIVIL", "AGETOP RODOVIARIA", "SEDOP", "DERPR",
    ]);
  });
});

describe("montarCatalogo", () => {
  const catalogo: BaseCatalogo[] = [
    { regiao: "Nacional", nome: "SINAPI", local: "SP", versaoOrcafascio: "2026-03" },
    { regiao: "Nacional", nome: "SICRO3", local: "SP", versaoOrcafascio: "2026-07", fonte: { id: "sicro-sudeste", chave: "SP" } },
    { regiao: "Sudeste", nome: "SUDECAP", local: "MG", versaoOrcafascio: "2026-04", fonte: { id: "sudecap" } },
  ];
  const linhas = montarLinhas(fontes, [
    item({ fonte_id: "sicro-sudeste", chave: "ES", referencia: "2026-08" }),
    item({ fonte_id: "sicro-sudeste", chave: "SP" }),
    item({ fonte_id: "sudecap" }),
  ], []);

  it("base sem fonte fica sem automação, com a versão do catálogo", () => {
    const [sinapi] = montarCatalogo(linhas, catalogo);
    expect(sinapi).toMatchObject({ linha: null, situacao: "sem_automacao", versaoOrcafascio: "2026-03" });
  });

  it("SICRO3 usa a leitura de SP e compara com a versão do catálogo", () => {
    const [, sicro, sudecap] = montarCatalogo(linhas, catalogo);
    expect(sicro.linha?.chave).toBe("SP");
    expect(sicro.situacao).toBe("em_dia");
    expect(sudecap).toMatchObject({ situacao: "nova_versao", versaoOrcafascio: "2026-04", versaoDoCatalogo: true });
  });

  it("versão informada na tela vale mais que a do catálogo", () => {
    const comInformada = montarLinhas(fontes, [item({ fonte_id: "sudecap", versao_orcafascio: "2026-07", versao_orcafascio_atualizada_em: "2026-12-04T00:00:00Z" })], []);
    const [, , sudecap] = montarCatalogo(comInformada, catalogo);
    expect(sudecap).toMatchObject({ situacao: "em_dia", versaoOrcafascio: "2026-07", versaoDoCatalogo: false });
  });
});

describe("base versionada por tabela (SEINFRA)", () => {
  const catalogo: BaseCatalogo[] = [
    { regiao: "Nordeste", nome: "SEINFRA", local: "CE", versaoOrcafascio: "028", fonte: { id: "seinfra" }, versaoPorTabela: true },
  ];
  const fontesSeinfra = [{ id: "seinfra", nome: "SEINFRA-CE", url: "https://c", ativa: true }];
  const lida = (over: Partial<Item> = {}) =>
    montarLinhas(fontesSeinfra, [item({ fonte_id: "seinfra", referencia: "2023-10", rotulo: "Tabela 028", ...over })], []);

  it("mesma tabela do catálogo está em dia", () => {
    expect(montarCatalogo(lida(), catalogo)[0]).toMatchObject({ situacao: "em_dia", versaoOrcafascio: "028" });
  });

  it("tabela nova é nova versão", () => {
    expect(montarCatalogo(lida({ referencia: "2026-12", rotulo: "Tabela 029" }), catalogo)[0].situacao).toBe("nova_versao");
  });

  it("depois de marcar como importada, mostra o número da tabela", () => {
    const [c] = montarCatalogo(lida({ versao_orcafascio: "2023-10", versao_orcafascio_atualizada_em: "2026-12-04T00:00:00Z" }), catalogo);
    expect(c).toMatchObject({ situacao: "em_dia", versaoOrcafascio: "028", versaoDoCatalogo: false });
  });
});
