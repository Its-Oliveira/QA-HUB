#!/usr/bin/env node
// Coletor de versões das bases de preços (passo 1: sem banco e sem tela).
// Visita cada fonte uma vez, lê a última versão publicada e compara com o estado anterior.
// Cada fonte termina em `mudou`, `sem_mudanca` ou `falhou`; falha nunca vira "sem novidade".
//
// Uso: node scripts/bases/coletor.mjs [--estado arq.json] [--saida dir] [--fonte id]

import { mkdirSync, readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { FONTES } from "./fontes.mjs";
import { robotsPermite } from "./robots.mjs";
import { assinatura, LeituraError } from "./util.mjs";

export const AGENTE = "QAHubBases/1.0 (verificacao diaria de versao de bases de precos)";
const TIMEOUT_MS = 45_000;
const ESPERA_RETENTATIVA_MS = 20_000;

export class AcessoNegadoError extends Error {}

/** Cliente HTTP que consulta o robots.txt de cada origem antes do primeiro acesso. */
export function criarHttp({ fetchImpl = fetch, esperar = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const robots = new Map();
  // Cookies por host, como um navegador: alguns sites (CAIXA) só respondem depois de
  // devolver um cookie no primeiro redirecionamento.
  const cookies = new Map();
  let requisicoes = 0;

  function guardarCookies(host, resp) {
    const lista = resp.headers.getSetCookie?.() ?? [];
    if (!lista.length) return;
    const jar = cookies.get(host) ?? new Map();
    for (const c of lista) {
      const [par] = c.split(";");
      const i = par.indexOf("=");
      if (i > 0) jar.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
    }
    cookies.set(host, jar);
  }

  /** Uma requisição seguindo até 5 redirecionamentos e levando os cookies do host. */
  async function pedir(url, opcoes) {
    let atual = url;
    let { method = "GET", body } = opcoes;
    for (let salto = 0; salto <= 5; salto++) {
      const host = new URL(atual).host;
      const jar = cookies.get(host);
      const resp = await fetchImpl(atual, {
        ...opcoes,
        method,
        body,
        headers: {
          "User-Agent": AGENTE,
          "Accept-Language": "pt-BR,pt;q=0.9",
          ...(jar?.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
          ...opcoes.headers,
        },
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      guardarCookies(host, resp);
      const destino = resp.headers.get("location");
      if (resp.status < 300 || resp.status > 399 || !destino) return resp;
      atual = new URL(destino, atual).href;
      if (resp.status === 303 || ((resp.status === 301 || resp.status === 302) && method === "POST")) {
        method = "GET";
        body = undefined;
      }
    }
    throw new Error(`redirecionamentos demais em ${new URL(url).host}`);
  }

  async function baixar(url, opcoes = {}) {
    for (let tentativa = 1; ; tentativa++) {
      try {
        requisicoes++;
        const resp = await pedir(url, opcoes);
        if (resp.status >= 500 && tentativa === 1) {
          await esperar(ESPERA_RETENTATIVA_MS);
          continue;
        }
        return resp;
      } catch (e) {
        if (tentativa > 1) throw new Error(`sem resposta de ${new URL(url).host}: ${e.cause?.code ?? e.name}`);
        await esperar(ESPERA_RETENTATIVA_MS);
      }
    }
  }

  async function permitido(url) {
    const origem = new URL(url).origin;
    if (!robots.has(origem)) {
      robots.set(origem, (async () => {
        const r = await baixar(`${origem}/robots.txt`);
        if (r.status >= 500) return { erro: `robots.txt de ${new URL(origem).host} indisponível (HTTP ${r.status})` };
        if (!r.ok) return { texto: "" };
        const tipo = r.headers.get("content-type") ?? "";
        return { texto: tipo.includes("html") ? "" : await r.text() };
      })());
    }
    const info = await robots.get(origem);
    if (info.erro) throw new AcessoNegadoError(info.erro);
    return robotsPermite(info.texto, url, AGENTE);
  }

  return {
    get requisicoes() { return requisicoes; },
    async texto(url, opcoes) {
      if (!(await permitido(url))) throw new AcessoNegadoError(`robots.txt não permite ${new URL(url).pathname}`);
      const r = await baixar(url, opcoes);
      if ([401, 403, 407, 429, 451].includes(r.status)) throw new AcessoNegadoError(`acesso negado (HTTP ${r.status}) em ${new URL(url).host}`);
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).host}`);
      return decodificar(new Uint8Array(await r.arrayBuffer()), r.headers.get("content-type"));
    },
  };
}

/**
 * Texto da resposta no charset certo: o do cabeçalho, senão o do <meta> da página, senão UTF-8.
 * Sites antigos (ORSE) ainda servem ISO-8859-1.
 */
export function decodificar(bytes, contentType) {
  const doCabecalho = contentType?.match(/charset=["']?([\w-]+)/i)?.[1];
  const inicio = new TextDecoder("latin1").decode(bytes.slice(0, 2048));
  const doMeta = inicio.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  for (const charset of [doCabecalho, doMeta]) {
    if (!charset) continue;
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      /* charset desconhecido: tenta o próximo */
    }
  }
  return new TextDecoder("utf-8").decode(bytes);
}

/** Compara a leitura com o estado anterior e decide o status da fonte. */
export function avaliar(leitura, anterior) {
  const itens = leitura.itens.map((i) => ({
    chave: i.chave,
    referencia: i.referencia,
    rotulo: i.rotulo,
    publicadoEm: i.publicadoEm,
    assinatura: assinatura(i.arquivos),
  }));
  const geral = assinatura(leitura.arquivosGerais ?? []);
  if (!itens.length || itens.some((i) => !/^\d{4}-\d{2}$/.test(i.referencia))) {
    throw new LeituraError("leitor devolveu versão sem mês de referência válido");
  }

  if (!anterior) {
    return { status: "mudou", motivo: "primeira leitura (sem estado anterior)", itens: itens.map((i) => ({ ...i, mudou: true })), assinaturaGeral: geral };
  }

  const antes = new Map(anterior.itens.map((i) => [i.chave ?? "", i]));
  const marcados = itens.map((i) => {
    const a = antes.get(i.chave ?? "");
    const mudou = !a || a.referencia !== i.referencia || a.publicadoEm !== i.publicadoEm || a.assinatura !== i.assinatura;
    return { ...i, mudou, anterior: a ? a.rotulo : null };
  });
  const mudaram = marcados.filter((i) => i.mudou);
  const sumiram = anterior.itens.filter((a) => !itens.some((i) => (i.chave ?? "") === (a.chave ?? "")));

  let motivo = null;
  if (mudaram.length) {
    motivo = mudaram.map((i) => `${i.chave ? i.chave + ": " : ""}${i.anterior ?? "—"} → ${i.rotulo}`).join("; ");
  } else if (sumiram.length) {
    motivo = `sumiu da página: ${sumiram.map((a) => a.chave).join(", ")}`;
  } else if (anterior.assinaturaGeral && anterior.assinaturaGeral !== geral) {
    motivo = "lista de arquivos mudou (versão mais recente igual): conferir retificação ou republicação";
  }
  return { status: motivo ? "mudou" : "sem_mudanca", motivo, itens: marcados, assinaturaGeral: geral };
}

export async function checarFonte(fonte, http, anterior) {
  const inicio = Date.now();
  const base = { id: fonte.id, nome: fonte.nome, url: fonte.url, checadoEm: new Date().toISOString() };
  try {
    const leitura = await fonte.coletar(http);
    const r = avaliar(leitura, anterior);
    return {
      ...base, ...r,
      paginaAtualizadaEm: leitura.paginaAtualizadaEm ?? null,
      observacao: leitura.observacao ?? null,
      conferenciaManual: false,
      duracaoMs: Date.now() - inicio,
    };
  } catch (e) {
    return {
      ...base,
      status: "falhou",
      motivo: e.message,
      tipoFalha: e instanceof AcessoNegadoError ? "acesso_negado" : e instanceof LeituraError ? "leitura" : "rede",
      conferenciaManual: true,
      itens: [],
      duracaoMs: Date.now() - inicio,
    };
  }
}

export function tabelaMarkdown(resultados) {
  const linhas = [
    "| Fonte | Status | Versão lida | Publicada em | Observação |",
    "| --- | --- | --- | --- | --- |",
  ];
  const icone = { mudou: "🆕 mudou", sem_mudanca: "✅ sem mudança", falhou: "❌ falhou" };
  for (const r of resultados) {
    const versao = r.itens.map((i) => `${i.chave ? i.chave + " " : ""}${i.rotulo}`).join("<br>") || "—";
    const pub = [...new Set(r.itens.map((i) => i.publicadoEm).filter(Boolean))].join(", ") || "—";
    const obs = [r.motivo, r.observacao, r.conferenciaManual ? "conferir manualmente" : null].filter(Boolean).join(" · ");
    linhas.push(`| [${r.nome}](${r.url}) | ${icone[r.status]} | ${versao} | ${pub} | ${obs.replace(/\|/g, "/") || ""} |`);
  }
  return linhas.join("\n");
}

/**
 * Envia o resultado para a Edge Function bases-checagem-webhook. Sem URL ou segredo
 * configurados, não envia (rodada local). Erro no envio lança exceção.
 */
export async function enviarResultado(payload, { url, segredo, fetchImpl = fetch } = {}) {
  if (!url || !segredo) return { enviado: false, motivo: "BASES_WEBHOOK_URL ou BASES_WEBHOOK_SECRET não configurado" };
  const resp = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Webhook-Secret": segredo },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const corpo = await resp.text();
  if (!resp.ok) throw new Error(`envio ao QA Hub falhou: HTTP ${resp.status} ${corpo.slice(0, 300)}`);
  const json = JSON.parse(corpo);
  return { enviado: true, gravadas: json.gravadas, ignoradas: json.ignoradas ?? [] };
}

async function main() {
  const { values } = parseArgs({
    options: {
      estado: { type: "string", default: "saida-bases/estado.json" },
      saida: { type: "string", default: "saida-bases" },
      fonte: { type: "string" },
    },
  });
  const estado = existsSync(values.estado) ? JSON.parse(readFileSync(values.estado, "utf8")) : { fontes: {} };
  const fontes = values.fonte ? FONTES.filter((f) => f.id === values.fonte) : FONTES;
  if (!fontes.length) throw new Error(`fonte desconhecida: ${values.fonte}`);

  const http = criarHttp();
  const resultados = [];
  for (const fonte of fontes) {
    const r = await checarFonte(fonte, http, estado.fontes[fonte.id]);
    resultados.push(r);
    console.log(`${r.status.padEnd(12)} ${fonte.nome}: ${r.itens.map((i) => `${i.chave ? i.chave + " " : ""}${i.rotulo}`).join(", ") || r.motivo}`);
    if (r.status === "falhou") console.log(`::warning title=${fonte.nome}::${r.motivo}`);
  }

  // Fonte que falhou mantém o estado anterior: a próxima leitura boa ainda detecta a mudança.
  const novoEstado = { atualizadoEm: new Date().toISOString(), fontes: { ...estado.fontes } };
  for (const r of resultados) {
    if (r.status !== "falhou") novoEstado.fontes[r.id] = { itens: r.itens.map(({ mudou, anterior, ...i }) => i), assinaturaGeral: r.assinaturaGeral, ultimaLeituraOk: r.checadoEm };
  }

  const payload = {
    execucao_id: process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`,
    geradoEm: new Date().toISOString(),
    requisicoes: http.requisicoes,
    resultados,
  };
  mkdirSync(values.saida, { recursive: true });
  writeFileSync(join(values.saida, "resultado.json"), JSON.stringify(payload, null, 2));

  const md = `## Bases de preços: checagem de ${payload.geradoEm.slice(0, 10)}\n\n${tabelaMarkdown(resultados)}\n\n${http.requisicoes} requisições no total.\n`;
  console.log("\n" + md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);

  // O estado só avança depois que o QA Hub recebeu o resultado; se o envio falhar,
  // a próxima rodada ainda vê a mudança como "mudou" e reenvia.
  const envio = await enviarResultado(payload, { url: process.env.BASES_WEBHOOK_URL, segredo: process.env.BASES_WEBHOOK_SECRET });
  if (envio.enviado) {
    console.log(`Enviado ao QA Hub: ${envio.gravadas} fonte(s) gravada(s)${envio.ignoradas.length ? `, ignoradas: ${envio.ignoradas.join(", ")}` : ""}.`);
    if (envio.ignoradas.length) console.log(`::warning title=Fontes não cadastradas::${envio.ignoradas.join(", ")}`);
  } else {
    console.log(`Não enviado ao QA Hub: ${envio.motivo}.`);
    // No Actions sem envio, o estado não avança: assim a primeira rodada configurada grava as versões atuais.
    if (process.env.GITHUB_ACTIONS) {
      console.log(`::warning title=Envio ao QA Hub::${envio.motivo}`);
      return;
    }
  }
  mkdirSync(dirname(values.estado), { recursive: true });
  writeFileSync(values.estado, JSON.stringify(novoEstado, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
