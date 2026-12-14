// Bases cujos sites só respondem a acessos do Brasil (SEDOP, ORSE, EMBASA, SCO-Rio).
// SINAPI: a CAIXA respondeu à sondagem de São Paulo, mas negou (403) as duas checagens reais de
// 09/12/2026. Saiu da rodada e voltou para "sem automação" (conferência manual). O leitor
// (interpretarSinapi) fica aqui para quando houver outro caminho autorizado. Dos servidores
// do GitHub (EUA) dão timeout ou 403; a Edge Function bases-coletor-br as lê rodando em São Paulo
// (chamada com "x-region: sa-east-1"). Sondagem de 09/12/2026: as quatro respondem de sa-east-1.
//
// Os leitores repetem os do coletor (scripts/bases/leitores/*.mjs) e precisam dar a MESMA
// assinatura: se ela mudasse, o webhook marcaria a versão como republicada. O HTML é lido por um
// DOM injetado (linkedom na Edge Function, jsdom nos testes), sem APIs do Deno aqui.

import {
  AcessoError,
  AGENTE,
  LeituraError,
  compararItens,
  referencia,
  tipoDaFalha,
  type ItemAnterior,
  type Leitura,
  type Sessao,
} from "./basesLogin.ts";

// ---------------------------------------------------------------------------------------------
// DOM mínimo que os leitores usam.

export interface El {
  textContent: string | null;
  getAttribute(nome: string): string | null;
  querySelector(sel: string): El | null;
  querySelectorAll(sel: string): ArrayLike<El> & Iterable<El>;
  parentElement: El | null;
}
export interface Doc {
  body: El | null;
  querySelector(sel: string): El | null;
  querySelectorAll(sel: string): ArrayLike<El> & Iterable<El>;
}
export type Analisador = (html: string) => Doc;

const texto = (el: El | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const todos = (raiz: Doc | El, sel: string) => Array.from(raiz.querySelectorAll(sel));

/** O mesmo que `a.href` no jsdom: o atributo resolvido contra o endereço da página. */
function hrefAbsoluto(a: El, base: string): string {
  const bruto = a.getAttribute("href") ?? "";
  try {
    return new URL(bruto.trim(), base).href;
  } catch {
    return bruto;
  }
}

const MESES: Record<string, number> = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4, maio: 5, mai: 5,
  junho: 6, jun: 6, julho: 7, jul: 7, agosto: 8, ago: 8, setembro: 9, set: 9, outubro: 10, out: 10,
  novembro: 11, nov: 11, dezembro: 12, dez: 12,
};
const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const mesDoNome = (nome: string) => MESES[normalizar(nome)] ?? null;

// ---------------------------------------------------------------------------------------------
// robots.txt (mesmas regras de scripts/bases/robots.mjs).

function casa(padrao: string, caminho: string) {
  const ancorado = padrao.endsWith("$");
  const corpo = (ancorado ? padrao.slice(0, -1) : padrao).split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + corpo + (ancorado ? "$" : "")).test(caminho);
}

export function robotsPermite(robots: string, url: string, agente = AGENTE): boolean {
  const grupos: { agentes: string[]; regras: { permitir: boolean; padrao: string }[] }[] = [];
  let atual: (typeof grupos)[number] | null = null;
  let lendoAgentes = false;
  for (const bruta of robots.split(/\r?\n/)) {
    const m = bruta.replace(/#.*/, "").trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const campo = m[1].toLowerCase();
    const valor = m[2].trim();
    if (campo === "user-agent") {
      if (!lendoAgentes) grupos.push((atual = { agentes: [], regras: [] }));
      atual!.agentes.push(valor.toLowerCase());
      lendoAgentes = true;
    } else if ((campo === "allow" || campo === "disallow") && atual) {
      lendoAgentes = false;
      if (valor) atual.regras.push({ permitir: campo === "allow", padrao: valor });
    } else {
      lendoAgentes = false;
    }
  }
  const nome = agente.toLowerCase();
  const especificos = grupos.filter((g) => g.agentes.some((a) => a !== "*" && nome.includes(a)));
  const regras = (especificos.length ? especificos : grupos.filter((g) => g.agentes.includes("*"))).flatMap((g) => g.regras);
  const u = new URL(url);
  const caminho = decodeURIComponent(u.pathname) + u.search;
  let melhor: { permitir: boolean; padrao: string } | null = null;
  for (const r of regras) {
    if (!casa(r.padrao, caminho)) continue;
    if (!melhor || r.padrao.length > melhor.padrao.length || (r.padrao.length === melhor.padrao.length && r.permitir)) melhor = r;
  }
  return melhor ? melhor.permitir : true;
}

/** Sessão que confere o robots.txt de cada site antes de visitar (uma vez por origem). */
export function comRobots(s: Sessao): Sessao {
  const cache = new Map<string, Promise<string>>();
  const robotsDe = (origem: string) => {
    if (!cache.has(origem)) {
      cache.set(origem, (async () => {
        const r = await s.texto(`${origem}/robots.txt`, { aceitarErro: true, headers: { Accept: "text/plain,*/*" } });
        if (r.status >= 500) throw new AcessoError(`robots.txt de ${new URL(origem).host} indisponível (HTTP ${r.status})`);
        return r.status >= 400 || (r.tipo ?? "").includes("html") ? "" : r.html;
      })());
    }
    return cache.get(origem)!;
  };
  return {
    get requisicoes() { return s.requisicoes; },
    async texto(url, init) {
      if (!robotsPermite(await robotsDe(new URL(url).origin), url)) throw new AcessoError(`robots.txt não permite ${new URL(url).pathname}`);
      return s.texto(url, init);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Leitores (espelho de scripts/bases/leitores/{sinapi,sedop,orse,embasa}.mjs).

// SINAPI (fora da rodada, ver o topo): API REST do SharePoint da CAIXA, categoria 888.
const ARQUIVO_SINAPI = /^SINAPI[-_](\d{4})[-_](\d{2})[-_]formato[-_]([a-z]+)(?:[-_]Retificacao(\d+))?\.zip$/i;

export function urlApiSinapi(origem = "https://www.caixa.gov.br") {
  const filtro = "Categoria/ID eq 888 and FSObjType eq 0 and OData__ModerationStatus eq 0";
  const q = new URLSearchParams({ $select: "Title,Modified,FileLeafRef,Descricao,Categoria/ID", $expand: "Categoria", $filter: filtro, $top: "5000" });
  return `${origem}/_api/web/lists/getbytitle('Downloads')/Items?${q.toString().replace(/\+/g, "%20")}`;
}

export function interpretarSinapi(corpo: string): Leitura {
  let resultados: unknown;
  try {
    resultados = JSON.parse(corpo)?.d?.results;
  } catch {
    throw new LeituraError("a lista de downloads da CAIXA não veio em JSON");
  }
  if (!Array.isArray(resultados)) throw new LeituraError("a lista de downloads da CAIXA veio sem resultados");
  const arquivos: { ano: number; mes: number; nome: string; alterado: string }[] = [];
  for (const r of resultados as Record<string, unknown>[]) {
    const m = String(r.FileLeafRef ?? "").match(ARQUIVO_SINAPI);
    if (!m) continue;
    const mes = Number(m[2]);
    if (mes < 1 || mes > 12) continue;
    arquivos.push({ ano: Number(m[1]), mes, nome: String(r.FileLeafRef), alterado: String(r.Modified ?? "") });
  }
  if (!arquivos.length) throw new LeituraError("nenhum arquivo 'SINAPI-AAAA-MM-formato-…' na categoria de downloads");
  const maior = Math.max(...arquivos.map((a) => a.ano * 100 + a.mes));
  const atuais = arquivos.filter((a) => a.ano * 100 + a.mes === maior);
  const { ano, mes } = atuais[0];
  const datas = atuais.map((a) => a.alterado.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return {
    itens: [{ chave: null, referencia: referencia(ano, mes), rotulo: `${NOMES_MES[mes - 1]}/${ano}`, publicadoEm: datas[0] ?? null, arquivos: atuais.map((a) => `${a.nome}|${a.alterado}`) }],
    arquivosGerais: arquivos.map((a) => `${a.nome}|${a.alterado}`),
  };
}

// SEDOP (SEOP-PA): blocos folha na ordem ano → mês → links.
export function interpretarSedop(doc: Doc, url: string): Leitura {
  const corpo = doc.querySelector("article .field-name-body, article") ?? doc.body;
  if (!corpo) throw new LeituraError("página da SEDOP sem corpo");
  const blocos = todos(corpo, "p, div").filter((el) => !el.querySelector("p, div"));
  const versoes: { ano: number; mes: number; links: string[] }[] = [];
  let ano: number | null = null;
  let mes: number | null = null;
  for (const b of blocos) {
    const t = texto(b).replace(/\u00a0/g, " ").replace(/:$/, "").trim();
    const links = todos(b, "a[href]").map((a) => hrefAbsoluto(a, url));
    if (/^\d{4}$/.test(t)) {
      ano = Number(t);
      mes = null;
    } else if (!links.length && mesDoNome(t)) {
      mes = mesDoNome(t);
    } else if (links.length && ano && mes) {
      let v = versoes.find((x) => x.ano === ano && x.mes === mes);
      if (!v) versoes.push((v = { ano, mes, links: [] }));
      v.links.push(...links);
    }
  }
  if (!versoes.length) throw new LeituraError("nenhum bloco ano → mês → link de planilha na página");
  const atual = versoes.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  return {
    itens: [{ chave: null, referencia: referencia(atual.ano, atual.mes), rotulo: `${NOMES_MES[atual.mes - 1]}/${atual.ano}`, publicadoEm: null, arquivos: atual.links }],
    arquivosGerais: versoes.flatMap((v) => v.links),
  };
}

// ORSE (CEHOP-SE): links downloads/AAAAMMDD-NN.ORSE na página inicial.
const ARQUIVO_ORSE = /downloads\/(\d{4})(\d{2})\d{2}-(\d{2})\.ORSE$/i;

export function interpretarOrse(doc: Doc): Leitura {
  const bases: { ano: number; mes: number; arquivo: string }[] = [];
  for (const a of todos(doc, "a[href]")) {
    const href = a.getAttribute("href") ?? "";
    const m = href.match(ARQUIVO_ORSE);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) bases.push({ ano: Number(m[1]), mes: Number(m[2]), arquivo: href });
  }
  if (!bases.length) throw new LeituraError("nenhum link 'downloads/AAAAMMDD-NN.ORSE' na página inicial");
  const maior = Math.max(...bases.map((b) => b.ano * 100 + b.mes));
  const atuais = bases.filter((b) => b.ano * 100 + b.mes === maior);
  const { ano, mes } = atuais[0];
  const aviso = texto(doc.body).match(/Liberada a base de dados do m[eê]s de ([A-Za-zçÇ]+)/i)?.[1] ?? null;
  return {
    itens: [{ chave: null, referencia: referencia(ano, mes), rotulo: `${NOMES_MES[mes - 1]}/${ano}`, publicadoEm: null, arquivos: atuais.map((b) => b.arquivo) }],
    arquivosGerais: bases.map((b) => b.arquivo),
    observacao: aviso && aviso.toLowerCase() !== NOMES_MES[mes - 1].toLowerCase() ? `aviso da página fala em ${aviso}` : null,
  };
}

// EMBASA: menu "Semestres" → páginas do ano mais recente → "DATA BASE – MÊS AAAA" e arquivos.
const DATA_BASE_EMBASA = /DATA\s+BASE\s*[–-]\s*([A-Za-zçÇ]+)\s*(?:DE\s+)?(\d{4})/i;

export function paginasEmbasa(doc: Doc, url: string): string[] {
  const titulo = todos(doc, "a").find((a) => /^semestres$/i.test(texto(a)));
  const menu = titulo?.parentElement?.querySelector("ul");
  if (!menu) throw new LeituraError("menu 'Semestres' não encontrado na página da EMBASA");
  const paginas = todos(menu, "a[href]")
    .map((a) => ({ href: hrefAbsoluto(a, url), ano: Number(texto(a).match(/^(\d{4})/)?.[1]) }))
    .filter((p) => p.ano);
  if (!paginas.length) throw new LeituraError("menu 'Semestres' sem páginas de tabela");
  const ano = Math.max(...paginas.map((p) => p.ano));
  return paginas.filter((p) => p.ano === ano).map((p) => p.href);
}

export function interpretarPaginaEmbasa(doc: Doc, url: string) {
  const m = texto(doc.body).match(DATA_BASE_EMBASA);
  const mes = m ? mesDoNome(m[1]) : null;
  if (!m || !mes) throw new LeituraError(`página ${new URL(url).pathname} sem 'DATA BASE – MÊS AAAA'`);
  const arquivos = todos(doc, "a[href*='/documents/']").map((a) => `${texto(a)}|${a.getAttribute("href")}`);
  return { ano: Number(m[2]), mes, nomeMes: m[1], arquivos };
}

export function juntarEmbasa(paginas: ReturnType<typeof interpretarPaginaEmbasa>[]): Leitura {
  if (!paginas.length) throw new LeituraError("nenhuma página de tabela lida");
  const maior = paginas.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  const nome = maior.nomeMes.charAt(0).toUpperCase() + maior.nomeMes.slice(1).toLowerCase();
  return {
    itens: [{ chave: null, referencia: referencia(maior.ano, maior.mes), rotulo: `${nome}/${maior.ano}`, publicadoEm: null, arquivos: maior.arquivos }],
    arquivosGerais: paginas.flatMap((p) => p.arquivos),
  };
}

// SCO-Rio: a referência que interessa é a da página de tabelas da Controladoria Geral do Município,
// porque só quando os arquivos saem ali dá para gerar os relatórios sintético e analítico e
// importar no OrçaFascio. A pesquisa de serviços (www2.rio.rj.gov.br/sco) às vezes mostra o mês
// seguinte antes, e por isso não é usada.
// A página tem blocos "• Mês de Referência: outubro/2026" seguidos dos ZIPs das Composições D e O
// (PDF e Excel). A versão é o maior mês que tem arquivos; a pasta de upload dos arquivos
// (wp-content/uploads/sites/29/AAAA/MM/) dá o mês da publicação.
const REFERENCIA_SCO = /M[eê]s\s+de\s+Refer[eê]ncia\s*:\s*([A-Za-zçÇ]+)\s*(?:\/|de)\s*(\d{4})/i;

export function interpretarSco(doc: Doc, url: string): Leitura {
  const corpo = doc.querySelector(".entry-content, article, main") ?? doc.body;
  if (!corpo) throw new LeituraError("página da Controladoria sem corpo");
  const versoes: { ano: number; mes: number; links: string[] }[] = [];
  let atual: (typeof versoes)[number] | null = null;
  for (const p of todos(corpo, "p, li")) {
    const m = texto(p).match(REFERENCIA_SCO);
    const mes = m ? mesDoNome(m[1]) : null;
    if (m && mes) {
      const ano = Number(m[2]);
      atual = versoes.find((v) => v.ano === ano && v.mes === mes) ?? null;
      if (!atual) versoes.push((atual = { ano, mes, links: [] }));
      continue;
    }
    if (atual) atual.links.push(...todos(p, "a[href]").map((a) => hrefAbsoluto(a, url)).filter((h) => /\/wp-content\/uploads\//i.test(h)));
  }
  const comArquivos = versoes.filter((v) => v.links.length);
  if (!comArquivos.length) throw new LeituraError("nenhum bloco 'Mês de Referência: mês/AAAA' com arquivos na página da Controladoria");
  const maior = comArquivos.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  const pastas = maior.links.map((h) => h.match(/\/uploads\/(?:sites\/\d+\/)?(\d{4})\/(\d{2})\//)).filter(Boolean).map((m) => `${m![1]}-${m![2]}`).sort();
  return {
    itens: [{
      chave: null,
      referencia: referencia(maior.ano, maior.mes),
      rotulo: `${NOMES_MES[maior.mes - 1]}/${maior.ano}`,
      publicadoEm: pastas[0] ?? null,
      arquivos: maior.links,
    }],
    arquivosGerais: comArquivos.flatMap((v) => v.links),
  };
}

// ---------------------------------------------------------------------------------------------
// Fontes e checagem.

export interface FonteBrasil {
  id: string;
  nome: string;
  url: string;
  ler(s: Sessao, analisar: Analisador): Promise<Leitura>;
}

export const FONTES_BRASIL: FonteBrasil[] = [
  {
    id: "sedop",
    nome: "SEDOP (SEOP-PA)",
    url: "https://www.seop.pa.gov.br/planilha-de-custo-0", // não usar /planilha-de-custo (sem -0): cópia parada
    async ler(s, analisar) {
      const r = await s.texto(this.url);
      return interpretarSedop(analisar(r.html), r.url);
    },
  },
  {
    id: "orse",
    nome: "ORSE",
    url: "https://orse.cehop.se.gov.br/",
    async ler(s, analisar) {
      return interpretarOrse(analisar((await s.texto(this.url)).html));
    },
  },
  {
    id: "embasa",
    nome: "EMBASA",
    url: "https://www.embasa.ba.gov.br/",
    async ler(s, analisar) {
      const inicial = await s.texto(this.url);
      const lidas = [];
      for (const href of paginasEmbasa(analisar(inicial.html), inicial.url)) {
        const p = await s.texto(href);
        lidas.push(interpretarPaginaEmbasa(analisar(p.html), p.url));
      }
      return juntarEmbasa(lidas);
    },
  },
  {
    id: "sco-rio",
    nome: "SCO-Rio",
    // Tabelas publicadas pela Controladoria (é quando dá para importar no OrçaFascio).
    url: "https://controladoria.prefeitura.rio/tabelas-do-sistema-de-custos-para-obras-e-servicos-de-engenharia-sco-rio/",
    async ler(s, analisar) {
      const r = await s.texto(this.url);
      return interpretarSco(analisar(r.html), r.url);
    },
  },
];

export async function checarBrasil(fonte: FonteBrasil, s: Sessao, analisar: Analisador, anteriores: (ItemAnterior & { rotulo?: string | null })[]) {
  const inicio = Date.now();
  const base = { id: fonte.id, checadoEm: new Date().toISOString() };
  try {
    const leitura = await fonte.ler(s, analisar);
    const itens = await compararItens(leitura, anteriores);
    const antes = new Map(anteriores.map((a) => [a.chave ?? "", a]));
    const mudaram = itens.filter((i) => i.mudou);
    return {
      ...base,
      status: mudaram.length ? "mudou" : "sem_mudanca",
      motivo: mudaram.length
        ? mudaram.map((i) => `${i.chave ? i.chave + ": " : ""}${antes.get(i.chave ?? "")?.rotulo ?? "—"} → ${i.rotulo}`).join("; ")
        : null,
      observacao: [leitura.observacao, "lida de São Paulo"].filter(Boolean).join(" · "),
      conferenciaManual: false,
      itens,
      duracaoMs: Date.now() - inicio,
    };
  } catch (e) {
    return {
      ...base, status: "falhou", motivo: (e as Error).message.slice(0, 300), tipoFalha: tipoDaFalha(e),
      conferenciaManual: true, itens: [], duracaoMs: Date.now() - inicio,
    };
  }
}
