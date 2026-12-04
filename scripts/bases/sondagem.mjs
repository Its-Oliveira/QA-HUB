#!/usr/bin/env node
// Sondagem: visita uma vez cada página candidata a fonte (lista em sondagem.json) com o mesmo
// cliente do coletor (robots.txt, User-Agent, cookies) e diz se respondeu. Serve para saber,
// antes de escrever um leitor, se o site atende os servidores do GitHub. Não grava nada no QA Hub.
//
// Uso: node scripts/bases/sondagem.mjs [arquivo.json]

import { appendFileSync, readFileSync } from "node:fs";
import { criarHttp } from "./coletor.mjs";

async function main() {
  const lista = JSON.parse(readFileSync(process.argv[2] ?? new URL("./sondagem.json", import.meta.url), "utf8"));
  const http = criarHttp();
  const linhas = ["| Base | Página | Resultado | Tamanho | Título |", "| --- | --- | --- | --- | --- |"];
  for (const { base, url } of lista) {
    const inicio = Date.now();
    let resultado, tamanho = "—", titulo = "—";
    try {
      const html = await http.texto(url);
      resultado = `✅ respondeu (${((Date.now() - inicio) / 1000).toFixed(1)} s)`;
      tamanho = `${Math.round(html.length / 1024)} KB`;
      titulo = html.match(/<title[^>]*>([^<]*)/i)?.[1]?.replace(/\s+/g, " ").trim().slice(0, 60) || "—";
    } catch (e) {
      resultado = `❌ ${e.message}`;
    }
    const host = new URL(url).host;
    console.log(`${base.padEnd(18)} ${resultado}`);
    linhas.push(`| ${base} | ${host} | ${resultado.replace(/\|/g, "/")} | ${tamanho} | ${titulo.replace(/\|/g, "/")} |`);
  }
  const md = `## Sondagem de fontes\n\n${linhas.join("\n")}\n\n${http.requisicoes} requisições.\n`;
  console.log("\n" + md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
