// Bases de preços que exigem login. Roda só nas Edge Functions (bases-coletor-login e
// bases-credenciais): usuário e senha vêm do banco (senha cifrada, ver basesCofre.ts) e nunca passam pelo GitHub.
//
// Sem APIs do Deno aqui: o arquivo é testado pelo Vitest (src/test/basesLogin.test.ts).
// Regras: nunca registrar senha, corpo de requisição nem HTML de página logada em log.

export const AGENTE = "QAHubBases/1.0 (verificacao diaria de versao de bases de precos)";

/** O site recusou usuário/senha: não tentar de novo até alguém salvar outra senha. */
export class LoginRecusadoError extends Error {}
/** A página respondeu, mas sem versão reconhecível. */
export class LeituraError extends Error {}
/** Bloqueio, captcha, sessão ocupada ou erro HTTP: conferência manual, sem contornar. */
export class AcessoError extends Error {}
/** O site não respondeu (timeout, DNS, conexão recusada). */
export class RedeError extends Error {}

export interface Item { chave: string | null; referencia: string; rotulo: string; publicadoEm: string | null; arquivos: string[] }
export interface Leitura { itens: Item[]; arquivosGerais: string[]; observacao?: string | null }

// ---------------------------------------------------------------------------------------------
// Cliente HTTP com cookies por host e redirecionamento manual (a sessão do site vive no cookie).

export interface Pedido { method?: string; body?: string; headers?: Record<string, string>; /** devolve 4xx/5xx em vez de lançar */ aceitarErro?: boolean }
export interface Resposta { url: string; html: string; status: number; tipo: string | null }

export interface Sessao {
  texto(url: string, init?: Pedido): Promise<Resposta>;
  requisicoes: number;
}

export function criarSessao(fetchImpl: typeof fetch = fetch, limite = 12): Sessao {
  const cookies = new Map<string, Map<string, string>>();
  const s: Sessao = {
    requisicoes: 0,
    async texto(url, init = {}) {
      let atual = url;
      let method = init.method ?? "GET";
      let body: string | undefined = init.body;
      for (let salto = 0; salto <= 5; salto++) {
        if (++s.requisicoes > limite) throw new AcessoError("limite de requisições da sessão atingido");
        const host = new URL(atual).host;
        const jar = cookies.get(host) ?? new Map();
        const headers: Record<string, string> = { "User-Agent": AGENTE, Accept: "text/html,application/json;q=0.9,*/*;q=0.8", ...(init.headers ?? {}) };
        if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
        let r: Response;
        try {
          r = await fetchImpl(atual, { method, body, headers, redirect: "manual", signal: AbortSignal.timeout(30_000) });
        } catch (e) {
          throw new RedeError(`sem resposta de ${host}: ${(e as Error).name}`);
        }
        const setCookies = (r.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
        for (const c of setCookies) {
          const [par] = c.split(";");
          const i = par.indexOf("=");
          if (i > 0) jar.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
        }
        cookies.set(host, jar);
        const destino = r.headers.get("location");
        if (r.status >= 300 && r.status < 400 && destino) {
          await r.body?.cancel();
          atual = new URL(destino, atual).href;
          if (r.status === 303 || method === "POST") { method = "GET"; body = undefined; }
          continue;
        }
        const tipo = r.headers.get("content-type");
        if (!r.ok && init.aceitarErro) {
          await r.body?.cancel();
          return { url: atual, html: "", status: r.status, tipo };
        }
        if ([401, 403, 407, 429, 451].includes(r.status)) throw new AcessoError(`acesso negado (HTTP ${r.status}) em ${host}`);
        if (!r.ok) throw new AcessoError(`HTTP ${r.status} em ${host}`);
        return { url: atual, html: decodificar(new Uint8Array(await r.arrayBuffer()), tipo), status: r.status, tipo };
      }
      throw new AcessoError("redirecionamentos demais");
    },
  };
  return s;
}

/** Charset do cabeçalho, depois do <meta>, depois UTF-8 (o SBC é ISO-8859-1). */
export function decodificar(bytes: Uint8Array, contentType: string | null): string {
  const doCabecalho = contentType?.match(/charset=["']?([\w-]+)/i)?.[1];
  const inicio = new TextDecoder("latin1").decode(bytes.slice(0, 2048));
  const doMeta = inicio.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  for (const cs of [doCabecalho, doMeta]) {
    if (!cs) continue;
    try { return new TextDecoder(cs).decode(bytes); } catch { /* charset desconhecido */ }
  }
  return new TextDecoder("utf-8").decode(bytes);
}

// ---------------------------------------------------------------------------------------------
// Utilidades de leitura (HTML por regex: as Edge Functions não têm DOM).

const MESES: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8,
  setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};
const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** HTML → texto corrido (sem tags, entidades básicas resolvidas, espaços colapsados). */
export function textoDoHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&([a-z])(acute|grave|circ|tilde|cedil|uml);/gi, (_, l) => l)
    .replace(/\s+/g, " ")
    .trim();
}

export const referencia = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, "0")}`;

/** Hash estável da lista de arquivos, igual ao do coletor (scripts/bases/util.mjs). */
export async function assinatura(arquivos: string[]): Promise<string> {
  const linhas = [...arquivos].map((a) => JSON.stringify(a)).sort().join("\n");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(linhas));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ---------------------------------------------------------------------------------------------
// Fontes com login.

export interface FonteLogin {
  id: string;
  nome: string;
  url: string;
  /** Entra e devolve o HTML da primeira página logada. LoginRecusadoError se a senha for recusada. */
  entrar(s: Sessao, usuario: string, senha: string): Promise<Resposta>;
  ler(s: Sessao, pagina: Resposta): Promise<Leitura>;
  /** Sai pelo próprio site (a conta pode ter limite de sessões). Nunca lança. */
  sair(s: Sessao, pagina: Resposta): Promise<void>;
}

// SBC (Informativo SBC): sistema Magic xpa em https://informativosbc.com.br/mgw?wlapp=SBC.
// O login é um POST no próprio /mgw com o guid da página. A tela inicial ("Conteúdo do
// Informativo") lista os meses no quadro "Composições Analíticas e Insumos": o primeiro é o atual.
const SBC = "https://informativosbc.com.br/mgw";

export function guidSbc(html: string): string {
  const guid = html.match(/NAME=["']?guid["']?\s+VALUE=["']?([^"'\s>]+)/i)?.[1];
  if (!guid) throw new AcessoError("tela de login do SBC sem o campo guid (layout mudou)");
  return guid;
}

export const telaDeLoginSbc = (html: string) => /NAME=["']?SenhaSBC/i.test(html);

export function interpretarSbc(html: string): Leitura {
  const texto = textoDoHtml(html);
  const inicio = semAcento(texto).indexOf("composicoes analiticas e insumos");
  if (inicio < 0) throw new LeituraError("quadro 'Composições Analíticas e Insumos' não encontrado");
  const fim = semAcento(texto).indexOf("custo do m", inicio);
  const trecho = texto.slice(inicio, fim > inicio ? fim : undefined);
  const meses = [...trecho.matchAll(/([A-Za-zçÇ]+)\s*\/\s*(\d{4})/g)]
    .map((m) => ({ mes: MESES[semAcento(m[1])], ano: Number(m[2]), texto: `${m[1]}/${m[2]}` }))
    .filter((m) => m.mes);
  if (!meses.length) throw new LeituraError("nenhum 'Mês/AAAA' no quadro de composições do SBC");
  const atual = meses.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  return {
    itens: [{ chave: null, referencia: referencia(atual.ano, atual.mes), rotulo: `${NOMES_MES[atual.mes - 1]}/${atual.ano}`, publicadoEm: null, arquivos: [atual.texto] }],
    arquivosGerais: meses.map((m) => m.texto),
  };
}

/** Link "Sair" da página logada do SBC (href ou action de formulário), se houver. */
export function linkSairSbc(html: string, base: string): string | null {
  const m = html.match(/<a[^>]+href=["']([^"']+)["'][^>]*>(?:(?!<\/a>)[\s\S])*?Sair\s*<\/a>/i);
  if (!m || /^javascript:/i.test(m[1])) return null;
  return new URL(m[1].replace(/&amp;/g, "&"), base).href;
}

export const FONTES_LOGIN: FonteLogin[] = [
  {
    id: "sbc",
    nome: "SBC (Informativo SBC)",
    url: `${SBC}?wlapp=SBC`,
    async entrar(s, usuario, senha) {
      const login = await s.texto(this.url);
      const corpo = new URLSearchParams({ MGWCHD: "0", wlapp: "SBC", guid: guidSbc(login.html), LoginSBC: usuario, SenhaSBC: senha, Entrar: "Entrar" });
      const r = await s.texto(SBC, { method: "POST", body: corpo.toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      if (telaDeLoginSbc(r.html)) throw new LoginRecusadoError("o SBC recusou usuário ou senha");
      return r;
    },
    async ler(_s, pagina) {
      return interpretarSbc(pagina.html);
    },
    async sair(s, pagina) {
      const link = linkSairSbc(pagina.html, pagina.url);
      if (link) await s.texto(link).catch(() => undefined);
    },
  },
];

// ---------------------------------------------------------------------------------------------
// Checagem: mesmo formato que o coletor envia para bases-checagem-webhook.

export const tipoDaFalha = (e: unknown) =>
  e instanceof LoginRecusadoError || e instanceof AcessoError ? "acesso_negado" : e instanceof LeituraError ? "leitura" : "rede";

/** Marca cada item como mudou ou não, comparando com o que está em bases_itens. */
export async function compararItens(leitura: Leitura, anteriores: ItemAnterior[]) {
  const antes = new Map(anteriores.map((a) => [a.chave ?? "", a]));
  return Promise.all(leitura.itens.map(async (i) => {
    const ass = await assinatura(i.arquivos);
    const a = antes.get(i.chave ?? "");
    const mudou = !a || a.referencia !== i.referencia || a.assinatura !== ass || (a.publicado_em ?? null) !== (i.publicadoEm ?? null);
    return { chave: i.chave, referencia: i.referencia, rotulo: i.rotulo, publicadoEm: i.publicadoEm, assinatura: ass, mudou };
  }));
}

export interface ItemAnterior { chave: string; referencia: string; assinatura: string; publicado_em: string | null }

export async function checar(fonte: FonteLogin, s: Sessao, usuario: string, senha: string, anteriores: ItemAnterior[]) {
  const inicio = Date.now();
  const base = { id: fonte.id, checadoEm: new Date().toISOString() };
  let pagina: Resposta | null = null;
  try {
    pagina = await fonte.entrar(s, usuario, senha);
    const leitura = await fonte.ler(s, pagina);
    const itens = await compararItens(leitura, anteriores);
    const mudaram = itens.filter((i) => i.mudou);
    return {
      resultado: {
        ...base, status: mudaram.length ? "mudou" : "sem_mudanca",
        motivo: mudaram.length ? mudaram.map((i) => i.rotulo).join("; ") : null,
        observacao: leitura.observacao ?? "via login", conferenciaManual: false, itens, duracaoMs: Date.now() - inicio,
      },
      loginOk: true, senhaRecusada: false,
    };
  } catch (e) {
    const recusada = e instanceof LoginRecusadoError;
    return {
      resultado: {
        ...base, status: "falhou",
        motivo: recusada ? "login recusado: atualize a senha em Credenciais" : (e as Error).message.slice(0, 300),
        tipoFalha: tipoDaFalha(e),
        conferenciaManual: true, itens: [], duracaoMs: Date.now() - inicio,
      },
      loginOk: !!pagina, senhaRecusada: recusada,
    };
  } finally {
    if (pagina) await fonte.sair(s, pagina).catch(() => undefined);
  }
}
