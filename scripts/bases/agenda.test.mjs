// @vitest-environment node
import { describe, expect, it } from "vitest";
import { deveRodar, horaBrasilia, normalizarHoras } from "./agenda.mjs";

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
  const base = { agora: as0807, horas: [8], ativa: true, ultimaChecagemEm: "2026-12-02T11:10:00Z" };

  it("roda no horário escolhido quando ainda não rodou hoje", () => {
    expect(deveRodar(base).rodar).toBe(true);
  });

  it("não roda antes do horário", () => {
    expect(deveRodar({ ...base, horas: [9] }).rodar).toBe(false);
  });

  it("roda atrasado se o GitHub pulou a hora certa", () => {
    expect(deveRodar({ ...base, horas: [6] }).rodar).toBe(true);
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

describe("vários horários", () => {
  // 08:00 e 14:00 em Brasília (11:00 e 17:00 UTC).
  const dois = { horas: [8, 14], ativa: true };
  const em = (utc) => new Date(`2026-12-03T${utc}:00Z`);

  it("roda no primeiro horário e espera o segundo", () => {
    expect(deveRodar({ ...dois, agora: em("11:07"), ultimaChecagemEm: "2026-12-02T17:05:00Z" }).rodar).toBe(true);
    const meio = deveRodar({ ...dois, agora: em("15:07"), ultimaChecagemEm: "2026-12-03T11:09:00Z" });
    expect(meio).toEqual({ rodar: false, motivo: "a checagem das 08:00 já rodou; próxima às 14:00" });
  });

  it("roda de novo no segundo horário, no mesmo dia", () => {
    expect(deveRodar({ ...dois, agora: em("17:07"), ultimaChecagemEm: "2026-12-03T11:09:00Z" }).rodar).toBe(true);
    expect(deveRodar({ ...dois, agora: em("18:07"), ultimaChecagemEm: "2026-12-03T17:09:00Z" }).rodar).toBe(false);
  });

  it("se o GitHub pular o primeiro, roda uma vez só pelo mais recente", () => {
    expect(deveRodar({ ...dois, agora: em("17:07"), ultimaChecagemEm: "2026-12-02T17:05:00Z" })).toMatchObject({ rodar: true, motivo: "horário agendado: 14:00", horario: "14:00" });
  });

  it("antes do primeiro horário do dia não roda", () => {
    expect(deveRodar({ ...dois, agora: em("09:07"), ultimaChecagemEm: null })).toEqual({ rodar: false, motivo: "ainda não são 08:00 em Brasília" });
  });
});

describe("normalizarHoras", () => {
  it("ordena e aceita até 4 horários distintos de 0 a 23", () => {
    expect(normalizarHoras([14, 8])).toEqual([8, 14]);
    expect(normalizarHoras([0, 6, 12, 18])).toEqual([0, 6, 12, 18]);
  });
  it("recusa lista inválida", () => {
    expect(normalizarHoras([8, 8])).toEqual([]);
    expect(normalizarHoras([24])).toEqual([]);
    expect(normalizarHoras([1, 2, 3, 4, 5])).toEqual([]);
    expect(normalizarHoras("8")).toEqual([]);
  });
});
