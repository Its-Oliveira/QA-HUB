#!/usr/bin/env node
// Decide se a rodada agendada da checagem de bases deve rodar agora.
// O workflow é acionado de hora em hora; o horário escolhido na tela do QA Hub fica no banco
// e é lido pela Edge Function bases-agenda. Roda no máximo uma vez por dia, na primeira
// hora cheia a partir do horário escolhido (o GitHub atrasa agendamentos em horários de pico).
// Sem dependências: roda antes do npm install, para a hora que não roda terminar em segundos.
//
// Saída: escreve rodar=true|false em $GITHUB_OUTPUT.

import { appendFileSync } from "node:fs";

/** Brasil sem horário de verão desde 2019: Brasília é sempre UTC-3. */
const FUSO_BRASILIA_MS = -3 * 3_600_000;
export const HORA_PADRAO = 8;

/** Hora de Brasília (0-23) e o instante em que o dia de Brasília começou, em UTC. */
export function horaBrasilia(agora) {
  const local = new Date(agora.getTime() + FUSO_BRASILIA_MS);
  const inicioDoDia = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - FUSO_BRASILIA_MS;
  return { hora: local.getUTCHours(), inicioDoDia };
}

/**
 * Roda se já passou do horário escolhido hoje e nenhuma checagem aconteceu desde esse horário.
 * Uma checagem manual depois do horário conta como a do dia.
 */
export function deveRodar({ agora, hora, ativa, ultimaChecagemEm }) {
  if (!ativa) return { rodar: false, motivo: "agendamento pausado no QA Hub" };
  const { hora: agoraHora, inicioDoDia } = horaBrasilia(agora);
  if (agoraHora < hora) return { rodar: false, motivo: `ainda não são ${String(hora).padStart(2, "0")}:00 em Brasília` };
  const marco = inicioDoDia + hora * 3_600_000;
  if (ultimaChecagemEm && new Date(ultimaChecagemEm).getTime() >= marco) {
    return { rodar: false, motivo: "a checagem de hoje já rodou" };
  }
  return { rodar: true, motivo: `horário agendado: ${String(hora).padStart(2, "0")}:00` };
}

async function lerAgenda() {
  const url = process.env.BASES_AGENDA_URL;
  const segredo = process.env.BASES_WEBHOOK_SECRET;
  if (!url || !segredo) throw new Error("BASES_AGENDA_URL ou BASES_WEBHOOK_SECRET não configurado");
  const resp = await fetch(url, { headers: { "X-Webhook-Secret": segredo }, signal: AbortSignal.timeout(20_000) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  if (!Number.isInteger(json.hora) || json.hora < 0 || json.hora > 23) throw new Error("hora inválida na resposta");
  return { hora: json.hora, ativa: json.ativa !== false, ultimaChecagemEm: json.ultima_checagem_em ?? null };
}

async function main() {
  const agora = new Date();
  let decisao;
  try {
    decisao = deveRodar({ agora, ...(await lerAgenda()) });
  } catch (e) {
    // Sem a agenda, mantém o comportamento antigo: uma vez por dia, na rodada das 08h.
    console.log(`::warning title=Agenda das bases::não consegui ler o horário no QA Hub (${e.message}); usando ${HORA_PADRAO}:00`);
    const rodar = horaBrasilia(agora).hora === HORA_PADRAO;
    decisao = { rodar, motivo: rodar ? "horário padrão" : `fora do horário padrão (${HORA_PADRAO}:00)` };
  }
  console.log(`${decisao.rodar ? "Rodar" : "Pular"}: ${decisao.motivo}.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `rodar=${decisao.rodar}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
