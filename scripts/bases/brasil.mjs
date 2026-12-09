// Pede ao QA Hub (Edge Function bases-coletor-br) a checagem das bases que só respondem a acessos
// do Brasil: SEDOP, ORSE, EMBASA e SCO-Rio. Das máquinas do GitHub (EUA) elas dão timeout ou 403;
// a função roda em São Paulo (cabeçalho x-region: sa-east-1). Aqui só chega o resumo.

import { appendFileSync } from "node:fs";
import { pedirChecagemComLogin, resumoMarkdown } from "./login.mjs";

export const REGIAO_BRASIL = "sa-east-1";

export function pedirChecagemBrasil({ url, segredo, execucaoId, fetchImpl }) {
  return pedirChecagemComLogin({ url, segredo, execucaoId, fetchImpl, cabecalhos: { "x-region": REGIAO_BRASIL }, funcao: "bases-coletor-br" });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await pedirChecagemBrasil({
    url: process.env.BASES_BRASIL_URL,
    segredo: process.env.BASES_WEBHOOK_SECRET,
    execucaoId: process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`,
  });
  let md = r.ok ? resumoMarkdown(r.fontes, "Nenhuma base lida.") : `Checagem das bases do Brasil não rodou: ${r.motivo}.`;
  if (r.ok && r.ignoradas?.length) md += `\n\nIgnoradas pelo QA Hub (não cadastradas em bases_fontes): ${r.ignoradas.join(", ")}.`;
  console.log(md);
  if (!r.ok) console.log(`::warning title=Bases lidas do Brasil::${r.motivo}`);
  for (const f of r.ok ? r.fontes : []) {
    if (f.status === "falhou") console.log(`::warning title=${f.id} (São Paulo)::${f.motivo ?? "falhou"}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Bases lidas do Brasil (Supabase em São Paulo)\n\n${md}\n`);
}
