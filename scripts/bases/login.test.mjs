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

describe("checagem das bases do Brasil", () => {
  it("pede a região de São Paulo", async () => {
    const { pedirChecagemBrasil } = await import("./brasil.mjs");
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true, fontes: [], ignoradas: ["sinapi"] })));
    const r = await pedirChecagemBrasil({ url: "https://x/fn", segredo: "s", execucaoId: "7", fetchImpl });
    expect(fetchImpl.mock.calls[0][1].headers["x-region"]).toBe("sa-east-1");
    expect(r.ignoradas).toEqual(["sinapi"]);
  });

  it("erro da função aparece com o motivo", async () => {
    const { pedirChecagemBrasil } = await import("./brasil.mjs");
    const fetchImpl = async () => new Response(JSON.stringify({ error: "rodando em us-east-1" }), { status: 421 });
    expect(await pedirChecagemBrasil({ url: "https://x/fn", segredo: "s", execucaoId: "7", fetchImpl })).toMatchObject({ ok: false, motivo: "HTTP 421: rodando em us-east-1" });
  });
});
