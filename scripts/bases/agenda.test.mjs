// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deveRodar, horaBrasilia } from "./agenda.mjs";

// 2026-12-03 11:07 UTC = 08:07 em Brasília.
const as0807 = new Date("2026-12-03T11:07:00Z");

describe("horaBrasilia", () => {
  it("converte para UTC-3 e acha o começo do dia em Brasília", () => {
    expect(horaBrasilia(as0807).hora).toBe(8);
    // 02:00 UTC do dia 4 ainda é dia 3 em Brasília (23:00).
    const r = horaBrasilia(new Date("2026-12-04T02:00:00Z"));
    expect(r.hora).toBe(23);
    expect(new Date(r.inicioDoDia).toISOString()).toBe("2026-12-03T03:00:00.000Z");
  });
});

describe("deveRodar", () => {
  const base = { agora: as0807, hora: 8, ativa: true, ultimaChecagemEm: "2026-12-02T11:10:00Z" };

  it("roda no horário escolhido quando ainda não rodou hoje", () => {
    expect(deveRodar(base).rodar).toBe(true);
  });

  it("não roda antes do horário", () => {
    expect(deveRodar({ ...base, hora: 9 }).rodar).toBe(false);
  });

  it("roda atrasado se o GitHub pulou a hora certa", () => {
    expect(deveRodar({ ...base, hora: 6 }).rodar).toBe(true);
  });

  it("não roda de novo no mesmo dia", () => {
    expect(deveRodar({ ...base, ultimaChecagemEm: "2026-12-03T11:01:00Z" }).rodar).toBe(false);
  });

  it("checagem manual antes do horário não conta como a do dia", () => {
    expect(deveRodar({ ...base, ultimaChecagemEm: "2026-12-03T10:30:00Z" }).rodar).toBe(true);
  });

  it("sem nenhuma checagem anterior, roda", () => {
    expect(deveRodar({ ...base, ultimaChecagemEm: null }).rodar).toBe(true);
  });

  it("agendamento pausado nunca roda", () => {
    expect(deveRodar({ ...base, ativa: false })).toEqual({ rodar: false, motivo: "agendamento pausado no QA Hub" });
  });
});
