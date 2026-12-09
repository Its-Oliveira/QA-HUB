// Pede ao QA Hub (Edge Function bases-coletor-login) a checagem das bases que exigem login.
// O login acontece no Supabase: este script não recebe usuário nem senha, só o resumo
// (fonte, status, versão), que vai para o log e para o resumo do job.

import { appendFileSync } from "node:fs";

export async function pedirChecagemComLogin({ url, segredo, execucaoId, fetchImpl = fetch, cabecalhos = {}, funcao = "bases-coletor-login" }) {
  if (!url || !segredo) return { ok: false, motivo: "endereço da função ou BASES_WEBHOOK_SECRET ausente" };
  let r;
  try {
    r = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Secret": segredo, ...cabecalhos },
      body: JSON.stringify({ execucao_id: execucaoId }),
      signal: AbortSignal.timeout(300_000),
    });
  } catch (e) {
    return { ok: false, motivo: `sem resposta: ${e.name}` };
  }
  if (r.status === 404) return { ok: false, motivo: `função ${funcao} ainda não publicada` };
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, motivo: `HTTP ${r.status}${typeof corpo.error === "string" ? `: ${corpo.error.slice(0, 200)}` : ""}` };
  return { ok: true, fontes: Array.isArray(corpo.fontes) ? corpo.fontes : [], ignoradas: Array.isArray(corpo.ignoradas) ? corpo.ignoradas : [] };
}

export function resumoMarkdown(fontes, vazio = "Nenhuma base com login ativa (cadastre em Bases de Preços → Credenciais).") {
  if (!fontes.length) return vazio;
  const icone = { mudou: "🆕 mudou", sem_mudanca: "✅ sem mudança", falhou: "❌ falhou" };
  const linhas = fontes.map((f) => `| ${f.id} | ${icone[f.status] ?? f.status} | ${f.versao ?? "—"} | ${f.motivo ?? ""} |`);
  return ["| Fonte | Status | Versão | Observação |", "| --- | --- | --- | --- |", ...linhas].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await pedirChecagemComLogin({
    url: process.env.BASES_LOGIN_URL,
    segredo: process.env.BASES_WEBHOOK_SECRET,
    execucaoId: process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`,
  });
  const md = r.ok ? resumoMarkdown(r.fontes) : `Checagem com login não rodou: ${r.motivo}.`;
  console.log(md);
  if (!r.ok) console.log(`::warning title=Bases com login::${r.motivo}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Bases com login\n\n${md}\n`);
}
