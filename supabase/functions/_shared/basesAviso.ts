// Aviso de cada rodada da checagem de bases: um cartão para o canal do Teams (fluxo do app
// Workflows) e `assunto`/`html` para o e-mail, quando ele entrar no fluxo.
// Com versão nova: lista o que mudou. Sem novidade: "rodou tudo certo" (serve de registro).
// Falhas sempre aparecem. Rodada sem nenhuma checagem gravada é erro: silêncio nunca vira
// "sem novidade". Sem APIs do Deno aqui: testado pelo Vitest (src/test/basesAviso.test.ts).

export interface ChecagemAviso {
  fonte_id: string;
  status: "mudou" | "sem_mudanca" | "falhou" | string;
  motivo: string | null;
  tipo_falha?: string | null;
  itens: { chave?: string | null; rotulo?: string | null; mudou?: boolean }[] | null;
}

export interface Rodada {
  checagens: ChecagemAviso[];
  /** id → nome em bases_fontes */
  nomes: Record<string, string>;
  /** "schedule" (agendada) ou "workflow_dispatch" (botão) */
  evento: string;
  /** Horário agendado que disparou a rodada ("08:00"), se agendada. */
  horario?: string | null;
  /** job.status do GitHub nos passos anteriores: success | failure | cancelled */
  conclusao: string;
  runUrl?: string | null;
  hubUrl?: string | null;
  agora: Date;
}

export type Tipo = "novidade" | "ok" | "erro";

const FUSO_BRASILIA_MS = -3 * 3_600_000;
const dois = (n: number) => String(n).padStart(2, "0");

/** "15/12/2026 08:07" em Brasília (UTC-3, sem horário de verão). */
export function dataHoraBrasilia(d: Date): string {
  const l = new Date(d.getTime() + FUSO_BRASILIA_MS);
  return `${dois(l.getUTCDate())}/${dois(l.getUTCMonth() + 1)}/${l.getUTCFullYear()} ${dois(l.getUTCHours())}:${dois(l.getUTCMinutes())}`;
}

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const TIPO_FALHA: Record<string, string> = {
  acesso_negado: "acesso negado",
  leitura: "página sem versão reconhecível",
  rede: "site não respondeu",
};

export function montarAviso(r: Rodada) {
  const nome = (id: string) => r.nomes[id] ?? id;
  const quando = r.evento === "schedule"
    ? `rodada agendada${r.horario ? ` das ${r.horario}` : ""}`
    : "rodada pelo botão";
  const momento = dataHoraBrasilia(r.agora);

  const mudaram = r.checagens.filter((c) => c.status === "mudou")
    .map((c) => ({ nome: nome(c.fonte_id), texto: c.motivo || (c.itens ?? []).filter((i) => i.mudou).map((i) => i.rotulo).join(", ") || "versão nova" }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const falhas = r.checagens.filter((c) => c.status === "falhou")
    .map((c) => ({ nome: nome(c.fonte_id), texto: c.motivo || TIPO_FALHA[c.tipo_falha ?? ""] || "falhou" }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const total = r.checagens.length;
  const quebrou = r.conclusao !== "success";

  let tipo: Tipo;
  let titulo: string;
  if (!total) {
    tipo = "erro";
    titulo = `❌ Bases de preços: a ${quando} não terminou`;
  } else if (mudaram.length) {
    tipo = "novidade";
    titulo = `🆕 Bases de preços: ${mudaram.length} ${mudaram.length === 1 ? "versão nova" : "versões novas"}`;
  } else if (falhas.length || quebrou) {
    tipo = "ok";
    titulo = "⚠️ Bases de preços: rodou, sem versão nova, com falhas";
  } else {
    tipo = "ok";
    titulo = "✅ Bases de preços: rodou tudo certo";
  }

  const resumo = !total
    ? "Nenhuma base foi registrada nesta rodada. Veja o log no GitHub."
    : `${total} ${total === 1 ? "base checada" : "bases checadas"}` +
      (mudaram.length ? "" : ", nenhuma versão nova") +
      (falhas.length ? ` · ${falhas.length} com falha` : "") +
      (quebrou ? " · algum passo da rodada terminou com erro (ver o log)" : "") + ".";

  // ---- Cartão (Adaptive Card 1.4) ----
  const body: unknown[] = [
    { type: "TextBlock", text: titulo, weight: "Bolder", size: "Medium", wrap: true },
    { type: "TextBlock", text: `${quando[0].toUpperCase()}${quando.slice(1)} · ${momento}`, isSubtle: true, spacing: "None", wrap: true },
    { type: "TextBlock", text: resumo, wrap: true },
  ];
  if (mudaram.length) {
    body.push({ type: "TextBlock", text: "Versões novas", weight: "Bolder", spacing: "Medium" });
    body.push({ type: "FactSet", facts: mudaram.map((m) => ({ title: m.nome, value: m.texto })) });
  }
  if (falhas.length) {
    body.push({ type: "TextBlock", text: "Com falha (conferir no site)", weight: "Bolder", spacing: "Medium", color: "Warning" });
    body.push({ type: "FactSet", facts: falhas.map((f) => ({ title: f.nome, value: f.texto })) });
  }
  const acoes = [
    ...(r.hubUrl ? [{ type: "Action.OpenUrl", title: "Abrir no QA Hub", url: r.hubUrl }] : []),
    ...(r.runUrl ? [{ type: "Action.OpenUrl", title: "Ver a rodada no GitHub", url: r.runUrl }] : []),
  ];
  const cartao = {
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    type: "AdaptiveCard",
    version: "1.4",
    body,
    ...(acoes.length ? { actions: acoes } : {}),
  };

  // ---- E-mail (quando entrar no fluxo) ----
  const lista = (t: string, itens: { nome: string; texto: string }[]) =>
    itens.length ? `<p><b>${t}</b></p><ul>${itens.map((i) => `<li><b>${escapar(i.nome)}:</b> ${escapar(i.texto)}</li>`).join("")}</ul>` : "";
  const links = [
    r.hubUrl ? `<a href="${escapar(r.hubUrl)}">Abrir no QA Hub</a>` : "",
    r.runUrl ? `<a href="${escapar(r.runUrl)}">Ver a rodada no GitHub</a>` : "",
  ].filter(Boolean).join(" · ");
  const html = `<p><b>${escapar(titulo)}</b><br>${escapar(`${quando} · ${momento}`)}</p><p>${escapar(resumo)}</p>` +
    lista("Versões novas", mudaram) + lista("Com falha (conferir no site)", falhas) + (links ? `<p>${links}</p>` : "");

  return {
    tipo,
    titulo,
    payload: {
      type: "message",
      assunto: `[QA Hub] ${titulo.replace(/^\S+\s/, "")}`,
      html,
      attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", contentUrl: null, content: cartao }],
    },
  };
}
