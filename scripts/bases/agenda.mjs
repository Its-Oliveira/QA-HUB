#!/usr/bin/env node
// Decide se a rodada agendada da checagem de bases deve rodar agora.
// O workflow é acionado de hora em hora; os horários escolhidos na tela do QA Hub (até 4 por dia)
// ficam no banco e são lidos pela Edge Function bases-agenda. Cada horário roda no máximo uma vez
// por dia, na primeira hora cheia a partir dele (o GitHub atrasa agendamentos em horários de pico).
// Sem dependências: roda antes do npm install, para a hora que não roda terminar em segundos.
//
// Saída: escreve rodar=true|false e horario=HH:00 (o horário que disparou) em $GITHUB_OUTPUT.

import { appendFileSync } from "node:fs";

/** Brasil sem horário de verão desde 2019: Brasília é sempre UTC-3. */
const FUSO_BRASILIA_MS = -3 * 3_600_000;
export const HORA_PADRAO = 8;
export const MAX_HORARIOS = 4;

/** Lista de horários válida: inteiros 0-23, sem repetição, em ordem. Vazia se inválida. */
export function normalizarHoras(horas) {
  if (!Array.isArray(horas)) return [];
  const validas = [...new Set(horas)].filter((h) => Number.isInteger(h) && h >= 0 && h <= 23).sort((a, b) => a - b);
  return validas.length === horas.length && validas.length <= MAX_HORARIOS ? validas : [];
}

const hh = (h) => `${String(h).padStart(2, "0")}:00`;

/** Hora de Brasília (0-23) e o instante em que o dia de Brasília começou, em UTC. */
export function horaBrasilia(agora) {
  const local = new Date(agora.getTime() + FUSO_BRASILIA_MS);
  const inicioDoDia = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - FUSO_BRASILIA_MS;
  return { hora: local.getUTCHours(), inicioDoDia };
}

/**
 * Roda se já passou de algum horário escolhido hoje e nenhuma checagem aconteceu desde o mais
 * recente deles. Uma checagem manual depois desse horário conta como a dele.
 */
export function deveRodar({ agora, horas, ativa, ultimaChecagemEm }) {
  if (!ativa) return { rodar: false, motivo: "agendamento pausado no QA Hub" };
  const { hora: agoraHora, inicioDoDia } = horaBrasilia(agora);
  const passados = horas.filter((h) => h <= agoraHora);
  if (!passados.length) return { rodar: false, motivo: `ainda não são ${hh(horas[0])} em Brasília` };
  const hora = Math.max(...passados);
  const marco = inicioDoDia + hora * 3_600_000;
  if (ultimaChecagemEm && new Date(ultimaChecagemEm).getTime() >= marco) {
    const proximo = horas.find((h) => h > agoraHora);
    return { rodar: false, motivo: `a checagem das ${hh(hora)} já rodou${proximo !== undefined ? `; próxima às ${hh(proximo)}` : ""}` };
  }
  return { rodar: true, motivo: `horário agendado: ${hh(hora)}`, horario: hh(hora) };
}

async function lerAgenda() {
  const url = process.env.BASES_AGENDA_URL;
  const segredo = process.env.BASES_WEBHOOK_SECRET;
  if (!url || !segredo) throw new Error("BASES_AGENDA_URL ou BASES_WEBHOOK_SECRET não configurado");
  const resp = await fetch(url, { headers: { "X-Webhook-Secret": segredo }, signal: AbortSignal.timeout(20_000) });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  // `horas` (vários horários); a função antiga só devolvia `hora`.
  const horas = normalizarHoras(Array.isArray(json.horas) && json.horas.length ? json.horas : [json.hora]);
  if (!horas.length) throw new Error("horários inválidos na resposta");
  return { horas, ativa: json.ativa !== false, ultimaChecagemEm: json.ultima_checagem_em ?? null };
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
    decisao = { rodar, motivo: rodar ? "horário padrão" : `fora do horário padrão (${HORA_PADRAO}:00)`, horario: rodar ? hh(HORA_PADRAO) : undefined };
  }
  console.log(`${decisao.rodar ? "Rodar" : "Pular"}: ${decisao.motivo}.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `rodar=${decisao.rodar}\nhorario=${decisao.horario ?? ""}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
