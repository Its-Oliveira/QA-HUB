import { describe, expect, it } from "vitest";
import { isBimCard } from "@/hooks/useWeeklyReport";

describe("Identificação BIM no relatório semanal", () => {
  it("classifica resumos iniciados por OF elétrico como BIM", () => {
    expect(isBimCard("OF elétrico - Erro na instalação", [], [])).toBe(true);
    expect(isBimCard("  of ELETRICO: Erro na instalação", [], [])).toBe(true);
  });

  it("classifica resumos iniciados por OF hidráulico como BIM", () => {
    expect(isBimCard("OF hidráulico - Erro na tubulação", [], [])).toBe(true);
    expect(isBimCard("  OF HIDRAULICO: Erro na tubulação", [], [])).toBe(true);
  });

  it("preserva a identificação existente por OrçaBIM, labels e componentes", () => {
    expect(isBimCard("OrçaBIM - Erro no projeto", [], [])).toBe(true);
    expect(isBimCard("Erro no projeto", ["BIM"], [])).toBe(true);
    expect(isBimCard("Erro no projeto", [], ["OrçaBIM"])).toBe(true);
  });

  it("não classifica as novas expressões no meio do resumo ou outros produtos", () => {
    expect(isBimCard("Erro no OF elétrico", [], [])).toBe(false);
    expect(isBimCard("Erro no OF hidráulico", [], [])).toBe(false);
    expect(isBimCard("OF orçamento - Erro", [], [])).toBe(false);
    expect(isBimCard("OF eletricometro - Erro", [], [])).toBe(false);
  });
});