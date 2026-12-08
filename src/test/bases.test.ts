import { describe, expect, it } from "vitest";
import {
  checagemAtrasada,
  formatarDataPublicacao,
  formatarReferencia,
  formatarRotulo,
  emAtualizacao,
  montarLinhas,
  situacaoDoItem,
  ultimaExecucao,
  type Checagem,
  type Fonte,
  type Item,
} from "@/lib/bases";

const item = (over: Partial<Item> = {}): Item => ({
  fonte_id: "sudecap",
  chave: "",
  referencia: "2026-07",
  rotulo: "Julho/2026",
  publicado_em: "2026-09-08",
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

const fonte = (id: string, nome = id): Fonte => ({ id, nome, url: `https://${id}`, ativa: true });
const chk = (fonte_id: string, checado_em: string, status: Checagem["status"] = "sem_mudanca"): Checagem => ({
  fonte_id, checado_em, status, motivo: null, tipo_falha: null, conferencia_manual: false,
});

describe("formatação", () => {
  it("mostra mês de referência e datas de publicação", () => {
    expect(formatarReferencia("2026-07")).toBe("jul/2026");
    expect(formatarReferencia("2026-07", "numero")).toBe("07/2026");
    expect(formatarReferencia(null)).toBe("—");
    expect(formatarDataPublicacao("2026-09-08")).toBe("08/09/2026");
    expect(formatarDataPublicacao("2026-11")).toBe("nov/2026");
  });
});

describe("situacaoDoItem", () => {
  it("sem versão informada pede para informar", () => {
    expect(situacaoDoItem(item())).toBe("nao_informada");
  });

  it("mês publicado mais novo que o do OrçaFascio é nova versão", () => {
    expect(situacaoDoItem(item({ versao_orcafascio: "2026-04" }))).toBe("nova_versao");
  });

  it("mesmo mês sem mudança depois de informado está em dia", () => {
    expect(situacaoDoItem(item({ versao_orcafascio: "2026-07", versao_orcafascio_atualizada_em: "2026-12-04T10:00:00Z" }))).toBe("em_dia");
  });

  it("mesmo mês, mas o site mudou depois (retificação), é republicada", () => {
    expect(
      situacaoDoItem(item({ versao_orcafascio: "2026-07", versao_orcafascio_atualizada_em: "2026-12-01T10:00:00Z", detectado_em: "2026-12-03T14:00:00Z" })),
    ).toBe("republicada");
  });

  it("base nunca lida", () => {
    expect(situacaoDoItem(null)).toBe("sem_leitura");
  });
});

describe("montarLinhas", () => {
  it("uma linha por estado no SICRO e fonte sem leitura ainda aparece", () => {
    const linhas = montarLinhas(
      [fonte("sicro-sudeste", "SICRO"), fonte("caern", "CAERN")],
      [item({ fonte_id: "sicro-sudeste", chave: "SP" }), item({ fonte_id: "sicro-sudeste", chave: "ES" })],
      [],
    );
    expect(linhas.map((l) => [l.fonte.id, l.chave, l.situacao])).toEqual([
      ["sicro-sudeste", "ES", "nao_informada"],
      ["sicro-sudeste", "SP", "nao_informada"],
      ["caern", "", "sem_leitura"],
    ]);
  });

  it("usa a checagem mais recente de cada fonte", () => {
    const [l] = montarLinhas([fonte("goinfra")], [item({ fonte_id: "goinfra" })], [
      chk("goinfra", "2026-12-02T11:00:00Z", "sem_mudanca"),
      chk("goinfra", "2026-12-03T11:00:00Z", "falhou"),
    ]);
    expect(l.ultimaChecagem?.status).toBe("falhou");
  });

  it("avisa quando a última leitura boa é antiga", () => {
    const [l] = montarLinhas([fonte("x")], [item({ fonte_id: "x", ultima_leitura_ok_em: "2026-11-25T11:00:00Z" })], [], new Date("2026-12-03T12:00:00Z"));
    expect(l.semLeituraBoaHaDias).toBe(8);
  });

  it("ignora fontes inativas", () => {
    expect(montarLinhas([{ ...fonte("x"), ativa: false }], [], [])).toEqual([]);
  });
});

describe("atraso da checagem diária", () => {
  const agora = new Date("2026-12-05T12:00:00Z");
  it("pega a execução mais recente", () => {
    expect(ultimaExecucao([chk("a", "2026-12-03T11:00:00Z"), chk("b", "2026-12-04T11:00:00Z")])).toBe("2026-12-04T11:00:00Z");
  });

  it("em dia até 36 h, atrasada depois disso ou sem nenhuma checagem", () => {
    expect(checagemAtrasada("2026-12-04T11:00:00Z", agora)).toBe(false);
    expect(checagemAtrasada("2026-12-03T11:00:00Z", agora)).toBe(true);
    expect(checagemAtrasada(null, agora)).toBe(true);
  });
});

describe("formatarRotulo", () => {
  it("troca o nome do mês pelo número no formato número", () => {
    expect(formatarRotulo("Agosto/2026", "2026-08", "numero")).toBe("08/2026");
    expect(formatarRotulo("Março/2026 (tabelas 348, 349)", "2026-03", "numero")).toBe("03/2026 (tabelas 348, 349)");
    expect(formatarRotulo("JULHO/2026 - Revisado", "2026-07", "numero")).toBe("07/2026 - Revisado");
  });
  it("mantém o rótulo no formato nome e quando não é mês", () => {
    expect(formatarRotulo("Agosto/2026", "2026-08", "nome")).toBe("Agosto/2026");
    expect(formatarRotulo("Boletim 203", "2026-09", "numero")).toBe("Boletim 203");
    expect(formatarRotulo("Tabela 028", "2026-01", "numero")).toBe("Tabela 028");
  });
  it("sem rótulo, usa a referência", () => {
    expect(formatarRotulo("", "2026-12", "numero")).toBe("12/2026");
    expect(formatarRotulo(null, "2026-12", "nome")).toBe("dez/2026");
  });
});

describe("emAtualizacao", () => {
  const marcado = item({ referencia: "2026-10", em_atualizacao_desde: "2026-12-08T15:00:00Z", em_atualizacao_referencia: "2026-10" });
  it("vale enquanto a base tem pendência", () => {
    expect(emAtualizacao(marcado, "nova_versao")).toEqual({ desde: "2026-12-08T15:00:00Z", referencia: "2026-10" });
    expect(emAtualizacao(marcado, "republicada")).not.toBeNull();
  });
  it("some quando a base fica em dia ou sem marca", () => {
    expect(emAtualizacao(marcado, "em_dia")).toBeNull();
    expect(emAtualizacao(item({ referencia: "2026-10" }), "nova_versao")).toBeNull();
    expect(emAtualizacao(null, "nova_versao")).toBeNull();
  });
});
