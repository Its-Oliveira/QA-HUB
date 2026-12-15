// Último passo da rodada: pede ao QA Hub (Edge Function bases-notificar) o aviso no canal do Teams.
// O endereço do fluxo do Teams fica só no Supabase; aqui só sai o título do aviso.
// Falha ao avisar vira aviso no log, não derruba a rodada.

import { appendFileSync } from "node:fs";

export async function pedirAviso({ url, segredo, execucaoId, evento, horario, conclusao, runUrl, fetchImpl = fetch }) {
  if (!url || !segredo) return { ok: false, motivo: "BASES_NOTIFICAR_URL ou BASES_WEBHOOK_SECRET ausente" };
  let r;
  try {
    r = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Secret": segredo },
      body: JSON.stringify({ execucao_id: execucaoId, evento, horario: horario || null, conclusao, run_url: runUrl }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    return { ok: false, motivo: `sem resposta: ${e.name}` };
  }
  if (r.status === 404) return { ok: false, motivo: "função bases-notificar ainda não publicada" };
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, motivo: `HTTP ${r.status}${typeof corpo.error === "string" ? `: ${corpo.error.slice(0, 200)}` : ""}` };
  if (corpo.repetida) return { ok: true, titulo: "aviso desta rodada já tinha sido enviado" };
  return corpo.ok ? { ok: true, titulo: corpo.titulo } : { ok: false, motivo: corpo.motivo ?? "aviso não enviado" };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const servidor = process.env.GITHUB_SERVER_URL ?? "https://github.com";
  const r = await pedirAviso({
    url: process.env.BASES_NOTIFICAR_URL,
    segredo: process.env.BASES_WEBHOOK_SECRET,
    execucaoId: process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`,
    evento: process.env.GITHUB_EVENT_NAME ?? "workflow_dispatch",
    horario: process.env.BASES_HORARIO,
    conclusao: process.env.BASES_CONCLUSAO ?? "success",
    runUrl: process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID ? `${servidor}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null,
  });
  const md = r.ok ? `Aviso enviado ao Teams: ${r.titulo}` : `Aviso no Teams não enviado: ${r.motivo}.`;
  console.log(md);
  if (!r.ok) console.log(`::warning title=Aviso no Teams::${r.motivo}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n### Aviso no Teams\n\n${md}\n`);
}
