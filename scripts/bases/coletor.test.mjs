// @vitest-environment node
import { describe, it, expect } from "vitest";
import { avaliar, checarFonte, criarHttp, decodificar, enviarResultado, AcessoNegadoError } from "./coletor.mjs";
import { robotsPermite } from "./robots.mjs";
import { LeituraError } from "./util.mjs";

const leitura = (rotulo = "Julho/2026", ref = "2026-07", arquivos = ["a.xls"], gerais = ["a.xls"]) => ({
  itens: [{ chave: null, referencia: ref, rotulo, publicadoEm: "2026-09-08", arquivos }],
  arquivosGerais: gerais,
});

describe("avaliar", () => {
  it("sem estado anterior é 'mudou' (primeira leitura)", () => {
    expect(avaliar(leitura(), undefined).status).toBe("mudou");
  });

  it("mesma versão e mesmos arquivos é 'sem_mudanca'", () => {
    const antes = avaliar(leitura(), undefined);
    expect(avaliar(leitura(), antes).status).toBe("sem_mudanca");
  });

  it("novo mês é 'mudou' com o antes e depois", () => {
    const antes = avaliar(leitura(), undefined);
    const r = avaliar(leitura("Outubro/2026", "2026-10"), antes);
    expect(r.status).toBe("mudou");
    expect(r.motivo).toBe("Julho/2026 → Outubro/2026");
  });

  it("republicação do mesmo mês (arquivo novo) é 'mudou'", () => {
    const antes = avaliar(leitura(), undefined);
    expect(avaliar(leitura(undefined, undefined, ["a.xls", "retificado.xls"]), antes).status).toBe("mudou");
  });

  it("mudança só em versões antigas também avisa", () => {
    const antes = avaliar(leitura(), undefined);
    const r = avaliar(leitura(undefined, undefined, undefined, ["a.xls", "abril-retificado.xls"]), antes);
    expect(r.status).toBe("mudou");
    expect(r.motivo).toMatch(/lista de arquivos mudou/);
  });

  it("rejeita versão sem mês de referência", () => {
    expect(() => avaliar(leitura("?", "sem data"), undefined)).toThrow(LeituraError);
  });
});

describe("checarFonte", () => {
  it("falha de leitura vira 'falhou', nunca 'sem_mudanca'", async () => {
    const fonte = { id: "x", nome: "X", url: "https://x/", coletar: async () => { throw new LeituraError("sem versão"); } };
    const r = await checarFonte(fonte, {}, avaliar(leitura(), undefined));
    expect(r).toMatchObject({ status: "falhou", tipoFalha: "leitura", conferenciaManual: true });
  });
});

describe("robots.txt", () => {
  const robots = `User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\nDisallow: /*print$\n`;
  it("aplica Allow mais específico e curingas", () => {
    expect(robotsPermite(robots, "https://s/wp-admin/admin-ajax.php", "QAHubBases")).toBe(true);
    expect(robotsPermite(robots, "https://s/wp-admin/edit.php", "QAHubBases")).toBe(false);
    expect(robotsPermite(robots, "https://s/pagina/print", "QAHubBases")).toBe(false);
    expect(robotsPermite(robots, "https://s/pagina/print/x", "QAHubBases")).toBe(true);
    expect(robotsPermite("", "https://s/qualquer", "QAHubBases")).toBe(true);
  });

  it("grupo específico do agente substitui o '*'", () => {
    const r = `User-agent: *\nDisallow: /\n\nUser-agent: QAHubBases\nAllow: /\n`;
    expect(robotsPermite(r, "https://s/a", "QAHubBases/1.0")).toBe(true);
  });
});

describe("criarHttp", () => {
  const resposta = (status, corpo = "", tipo = "text/plain") => new Response(corpo, { status, headers: { "content-type": tipo } });
  const semEspera = async () => {};

  it("não acessa o que o robots.txt proíbe", async () => {
    const chamadas = [];
    const http = criarHttp({ esperar: semEspera, fetchImpl: async (url) => {
      chamadas.push(url);
      return url.endsWith("/robots.txt") ? resposta(200, "User-agent: *\nDisallow: /privado") : resposta(200, "ok");
    } });
    await expect(http.texto("https://s/privado/x")).rejects.toBeInstanceOf(AcessoNegadoError);
    expect(chamadas).toEqual(["https://s/robots.txt"]);
  });

  it("403 vira acesso negado, sem tentar contornar", async () => {
    let n = 0;
    const http = criarHttp({ esperar: semEspera, fetchImpl: async (url) => (url.endsWith("/robots.txt") ? resposta(404) : (n++, resposta(403))) });
    await expect(http.texto("https://s/p")).rejects.toBeInstanceOf(AcessoNegadoError);
    expect(n).toBe(1);
  });

  it("tenta de novo uma única vez em erro 5xx", async () => {
    let n = 0;
    const http = criarHttp({ esperar: semEspera, fetchImpl: async (url) => (url.endsWith("/robots.txt") ? resposta(404) : (++n === 1 ? resposta(503) : resposta(200, "ok"))) });
    expect(await http.texto("https://s/p")).toBe("ok");
    expect(n).toBe(2);
  });
});

describe("enviarResultado", () => {
  const payload = { execucao_id: "1", resultados: [] };

  it("sem URL ou segredo não envia", async () => {
    const r = await enviarResultado(payload, { url: "", segredo: "", fetchImpl: () => { throw new Error("não deveria chamar"); } });
    expect(r.enviado).toBe(false);
  });

  it("manda o segredo no header e lê a resposta", async () => {
    let recebido;
    const r = await enviarResultado(payload, {
      url: "https://x/functions/v1/bases-checagem-webhook",
      segredo: "s3",
      fetchImpl: async (url, opts) => { recebido = opts; return new Response(JSON.stringify({ ok: true, gravadas: 6, ignoradas: [] })); },
    });
    expect(recebido.headers["X-Webhook-Secret"]).toBe("s3");
    expect(JSON.parse(recebido.body)).toEqual(payload);
    expect(r).toEqual({ enviado: true, gravadas: 6, ignoradas: [] });
  });

  it("erro do servidor vira exceção (o estado não avança)", async () => {
    await expect(enviarResultado(payload, { url: "https://x", segredo: "s", fetchImpl: async () => new Response('{"error":"Unauthorized"}', { status: 401 }) }))
      .rejects.toThrow(/HTTP 401/);
  });
});

describe("criarHttp: redirecionamento com cookie", () => {
  it("segue o 302 levando o cookie recebido", async () => {
    const vistos = [];
    const http = criarHttp({
      esperar: async () => {},
      fetchImpl: async (url, op) => {
        vistos.push([url, op.headers.Cookie ?? null]);
        if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
        if (!op.headers.Cookie) return new Response(null, { status: 302, headers: { location: url, "set-cookie": "security=true; path=/" } });
        return new Response("ok", { status: 200 });
      },
    });
    expect(await http.texto("https://s/p")).toBe("ok");
    expect(vistos.slice(-2)).toEqual([["https://s/p", null], ["https://s/p", "security=true"]]);
  });
});

describe("decodificar", () => {
  const latin1 = new Uint8Array([...Buffer.from("<meta charset=iso-8859-1>Or", "latin1"), 0xe7, 0x61]);
  it("usa o charset do <meta> quando o cabeçalho não diz", () => {
    expect(decodificar(latin1, "text/html")).toContain("Orça");
  });
  it("sem charset, lê como UTF-8", () => {
    expect(decodificar(new TextEncoder().encode("Orça"), null)).toBe("Orça");
  });
});
