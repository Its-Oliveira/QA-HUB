// @vitest-environment node
import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";
import { criarSessao, assinatura } from "../../supabase/functions/_shared/basesLogin";
import {
  FONTES_BRASIL,
  checarBrasil,
  comRobots,
  interpretarOrse,
  interpretarPaginaEmbasa,
  interpretarSedop,
  interpretarSco,
  interpretarSinapi,
  juntarEmbasa,
  paginasEmbasa,
  robotsPermite,
  type Analisador,
} from "../../supabase/functions/_shared/basesBrasil";

const analisar: Analisador = (html) => new JSDOM(html).window.document as never;

describe("fontes lidas de São Paulo", () => {
  it("SINAPI fica fora da rodada (a CAIXA nega a automação)", () => {
    expect(FONTES_BRASIL.map((f) => f.id)).toEqual(["sedop", "orse", "embasa", "sco-rio"]);
  });
});

describe("leitores das bases do Brasil", () => {
  it("SINAPI: maior AAAA-MM e primeira data do mês", () => {
    const corpo = JSON.stringify({ d: { results: [
      { FileLeafRef: "SINAPI-2026-09-formato-xlsx.zip", Modified: "2026-10-10T12:00:00Z" },
      { FileLeafRef: "SINAPI-2026-10-formato-xlsx.zip", Modified: "2026-11-14T12:00:00Z" },
      { FileLeafRef: "SINAPI_2026_10_formato_pdf.zip", Modified: "2026-11-12T09:00:00Z" },
      { FileLeafRef: "manual.pdf", Modified: "2026-11-20T09:00:00Z" },
    ] } });
    const l = interpretarSinapi(corpo);
    expect(l.itens[0]).toMatchObject({ referencia: "2026-10", rotulo: "Outubro/2026", publicadoEm: "2026-11-12" });
    expect(l.itens[0].arquivos).toHaveLength(2);
    expect(() => interpretarSinapi("<html>bloqueado</html>")).toThrow(/JSON/);
  });

  it("SEDOP: último ano → mês com link, links absolutos", () => {
    const html = `<article><div class="field-name-body">
      <p>2026</p><p>Maio:</p><p><a href="/files/maio.xlsx">Planilha de custo</a></p>
      <p>Outubro</p><p><a href="/files/out.xlsx">Planilha de custo</a> <a href="/files/ccu.pdf">CCU</a></p>
      <p>Dezembro</p></div></article>`;
    const l = interpretarSedop(analisar(html), "https://www.seop.pa.gov.br/planilha-de-custo-0");
    expect(l.itens[0]).toMatchObject({ referencia: "2026-10", rotulo: "Outubro/2026" });
    expect(l.itens[0].arquivos).toEqual(["https://www.seop.pa.gov.br/files/out.xlsx", "https://www.seop.pa.gov.br/files/ccu.pdf"]);
    expect(() => interpretarSedop(analisar("<article><p>nada</p></article>"), "https://x/")).toThrow(/nenhum bloco/);
  });

  it("ORSE: arquivo AAAAMMDD-NN.ORSE e aviso divergente", () => {
    const html = `<body>Liberada a base de dados do mês de Outubro do ORSE
      <a href="downloads/20260901-01.ORSE">base</a><a href="downloads/20260801-02.ORSE">anterior</a></body>`;
    const l = interpretarOrse(analisar(html));
    expect(l.itens[0]).toMatchObject({ referencia: "2026-09", rotulo: "Setembro/2026", arquivos: ["downloads/20260901-01.ORSE"] });
    expect(l.observacao).toMatch(/Outubro/);
  });

  it("EMBASA: páginas do ano mais recente e maior data base", () => {
    const inicial = `<ul><li><a href="#">Semestres</a><ul>
      <li><a href="/web/guest/2026-1">2026.1</a></li><li><a href="/web/guest/2026">2026</a></li><li><a href="/web/guest/2025">2025</a></li>
      </ul></li></ul>`;
    expect(paginasEmbasa(analisar(inicial), "https://www.embasa.ba.gov.br/")).toEqual([
      "https://www.embasa.ba.gov.br/web/guest/2026-1", "https://www.embasa.ba.gov.br/web/guest/2026",
    ]);
    const p1 = interpretarPaginaEmbasa(analisar(`<body>TABELA – EMBASA (DATA BASE – JUNHO 2026) <a href="/documents/a-R2.pdf">A</a></body>`), "https://x/2026-1");
    const p2 = interpretarPaginaEmbasa(analisar(`<body>DATA BASE – DEZEMBRO DE 2025 <a href="/documents/b.pdf">B</a></body>`), "https://x/2026");
    expect(juntarEmbasa([p1, p2]).itens[0]).toMatchObject({ referencia: "2026-06", rotulo: "Junho/2026", arquivos: ["A|/documents/a-R2.pdf"] });
  });
});

describe("SCO-Rio (Controladoria)", () => {
  const base = "https://controladoria.prefeitura.rio/tabelas-do-sistema-de-custos-para-obras-e-servicos-de-engenharia-sco-rio/";
  const zip = (pasta: string, nome: string) => `<p><a href="https://controladoria.prefeitura.rio/wp-content/uploads/sites/29/${pasta}/${nome}.zip">${nome}</a></p>`;
  const pagina = `<div class="entry-content">
    <p>Acesse aqui: <a href="https://infraestrutura.prefeitura.rio/sistema-de-custo-de-obra/">site</a></p>
    <p><a href="https://controladoria.prefeitura.rio/wp-content/uploads/sites/29/2022/04/Decreto.pdf">Decreto</a></p>
    <p>&#8212;&#8212;</p>
    <p><strong>• Mês de Referência: novembro/2026</strong></p>
    <p>(em breve)</p>
    <p><strong>• Mês de Referência: outubro/2026</strong></p>
    <p><em><strong>Desonerado</strong></em></p>
    ${zip("2026/11", "COMPOSICOES-D-PDF")}${zip("2026/11", "COMPOSICOES-D-EXCEL")}
    <p><em><strong>Com encargos</strong></em></p>
    ${zip("2026/11", "COMPOSICOES-O-PDF")}${zip("2026/11", "COMPOSICOES-O-EXCEL")}
    <p><strong>• Mês de Referência: setembro/2026</strong></p>
    ${zip("2026/10", "COMPOSICOES-D-PDF")}
  </div>`;

  it("maior mês com arquivos; publicação pela pasta de upload", () => {
    const l = interpretarSco(analisar(pagina), base);
    expect(l.itens[0]).toMatchObject({ referencia: "2026-10", rotulo: "Outubro/2026", publicadoEm: "2026-11" });
    expect(l.itens[0].arquivos).toHaveLength(4);
    expect(l.itens[0].arquivos.every((a) => a.includes("/2026/11/"))).toBe(true);
    expect(l.arquivosGerais).toHaveLength(5); // o decreto, antes do primeiro bloco, fica de fora
  });

  it("página sem blocos de referência é falha de leitura", () => {
    expect(() => interpretarSco(analisar("<div class='entry-content'><p>Em manutenção</p></div>"), base)).toThrow(/Mês de Referência/);
  });
});

describe("acesso", () => {
  it("robots.txt: Disallow e regra mais longa", () => {
    const robots = "User-agent: *\nDisallow: /_layouts/\nDisallow: /privado\nAllow: /privado/publico";
    expect(robotsPermite(robots, "https://x/_api/web/lists")).toBe(true);
    expect(robotsPermite(robots, "https://x/_layouts/15/a.aspx")).toBe(false);
    expect(robotsPermite(robots, "https://x/privado/publico/1")).toBe(true);
  });

  it("segue o 302 com cookie para o mesmo endereço e confere robots antes", async () => {
    const pedidos: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const cookie = (init.headers as Record<string, string>).Cookie;
      pedidos.push(`${new URL(url).pathname}${cookie ? " +cookie" : ""}`);
      if (!cookie) return new Response("", { status: 302, headers: { location: url, "set-cookie": "security=abc; path=/" } });
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nDisallow: /_layouts/", { headers: { "content-type": "text/plain" } });
      return new Response(JSON.stringify({ d: { results: [{ FileLeafRef: "SINAPI-2026-10-formato-xlsx.zip", Modified: "2026-11-12T09:00:00Z" }] } }), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const s = comRobots(criarSessao(fetchImpl, 15));
    const r = await s.texto("https://www.caixa.gov.br/_api/web/lists/getbytitle('Downloads')/Items", { headers: { Accept: "application/json;odata=verbose" } });
    expect(interpretarSinapi(r.html).itens[0].referencia).toBe("2026-10");
    expect(pedidos).toEqual(["/robots.txt", "/robots.txt +cookie", "/_api/web/lists/getbytitle('Downloads')/Items +cookie"]);
  });

  it("robots.txt que proíbe vira acesso negado, sem visitar a página", async () => {
    const visitados: string[] = [];
    const fetchImpl = (async (url: string) => {
      visitados.push(new URL(url).pathname);
      return new Response("User-agent: *\nDisallow: /", { headers: { "content-type": "text/plain" } });
    }) as unknown as typeof fetch;
    const r = await checarBrasil(FONTES_BRASIL.find((f) => f.id === "orse")!, comRobots(criarSessao(fetchImpl)), analisar, []);
    expect(r).toMatchObject({ status: "falhou", tipoFalha: "acesso_negado", conferenciaManual: true });
    expect(visitados).toEqual(["/robots.txt"]);
  });
});

describe("checarBrasil", () => {
  const orse = FONTES_BRASIL.find((f) => f.id === "orse")!;
  const pagina = `<body><a href="downloads/20260901-01.ORSE">base</a></body>`;
  const fetchOk = (async (url: string) =>
    url.endsWith("/robots.txt") ? new Response("", { status: 404 }) : new Response(pagina, { headers: { "content-type": "text/html; charset=utf-8" } })) as unknown as typeof fetch;

  it("primeira leitura é mudou; mesma assinatura é sem_mudanca", async () => {
    const r1 = await checarBrasil(orse, comRobots(criarSessao(fetchOk)), analisar, []);
    expect(r1).toMatchObject({ status: "mudou", motivo: "— → Setembro/2026" });
    const ass = await assinatura(["downloads/20260901-01.ORSE"]);
    const r2 = await checarBrasil(orse, comRobots(criarSessao(fetchOk)), analisar, [{ chave: "", referencia: "2026-09", rotulo: "Setembro/2026", assinatura: ass, publicado_em: null }]);
    expect(r2).toMatchObject({ status: "sem_mudanca", motivo: null });
    expect(r2.itens[0]).toMatchObject({ assinatura: ass, mudou: false });
  });

  it("sem resposta é falha de rede, nunca sem_mudanca", async () => {
    const fetchFalha = (async () => { throw new TypeError("timeout"); }) as unknown as typeof fetch;
    const r = await checarBrasil(orse, comRobots(criarSessao(fetchFalha)), analisar, []);
    expect(r).toMatchObject({ status: "falhou", tipoFalha: "rede", itens: [] });
  });

  it("página sem versão é falha de leitura", async () => {
    const fetchVazio = (async () => new Response("<body>manutenção</body>", { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    const r = await checarBrasil(orse, comRobots(criarSessao(fetchVazio)), analisar, []);
    expect(r).toMatchObject({ status: "falhou", tipoFalha: "leitura" });
  });
});
