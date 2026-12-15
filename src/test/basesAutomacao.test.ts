import { describe, expect, it } from "vitest";
import { formatarHoras, horasDaAgenda } from "@/lib/basesAutomacao";

describe("horários da agenda", () => {
  it("formata um ou vários horários em ordem", () => {
    expect(formatarHoras([8])).toBe("08:00");
    expect(formatarHoras([14, 8])).toBe("08:00 e 14:00");
    expect(formatarHoras([18, 8, 12])).toBe("08:00, 12:00 e 18:00");
  });

  it("usa `hora` enquanto a agenda não tem `horas`", () => {
    expect(horasDaAgenda({ hora: 9 })).toEqual([9]);
    expect(horasDaAgenda({ hora: 9, horas: [] })).toEqual([9]);
    expect(horasDaAgenda({ hora: 8, horas: [14, 8] })).toEqual([8, 14]);
  });
});
