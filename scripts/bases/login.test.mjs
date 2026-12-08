// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { pedirChecagemComLogin, resumoMarkdown } from "./login.mjs";

describe("checagem com login", () => {
  it("manda só o id da rodada e o segredo", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true, fontes: [{ id: "sbc", status: "mudou", versao: "Dezembro/2026" }] })));
    const r = await pedirChecagemComLogin({ url: "https://x/fn", segredo: "s", execucaoId: "42", fetchImpl });
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ execucao_id: "42" });
    expect(r.fontes[0].versao).toBe("Dezembro/2026");
  });

  it("função ainda não publicada vira aviso, não erro", async () => {
    const r = await pedirChecagemComLogin({ url: "https://x/fn", segredo: "s", execucaoId: "1", fetchImpl: async () => new Response("", { status: 404 }) });
    expect(r).toMatchObject({ ok: false, motivo: expect.stringMatching(/não publicada/) });
  });

  it("resumo sem fontes orienta a cadastrar", () => {
    expect(resumoMarkdown([])).toMatch(/Credenciais/);
  });
});
