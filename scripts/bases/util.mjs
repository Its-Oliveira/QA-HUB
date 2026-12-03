// Funções puras compartilhadas pelos leitores de bases de preços.

import { createHash } from "node:crypto";
import { JSDOM, VirtualConsole } from "jsdom";

const MESES = {
  janeiro: 1, jan: 1,
  fevereiro: 2, fev: 2,
  marco: 3, mar: 3,
  abril: 4, abr: 4,
  maio: 5, mai: 5,
  junho: 6, jun: 6,
  julho: 7, jul: 7,
  agosto: 8, ago: 8,
  setembro: 9, set: 9,
  outubro: 10, out: 10,
  novembro: 11, nov: 11,
  dezembro: 12, dez: 12,
};

/** Minúsculas e sem acento, para comparar nomes de meses e títulos. */
export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "Março", "MAR", "marco" → 3; desconhecido → null. */
export function mesDoNome(nome) {
  return MESES[normalizar(nome)] ?? null;
}

/** (2026, 7) → "2026-07". */
export function referencia(ano, mes) {
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

/** "08/09/2026" ou "08-09-2026" → "2026-09-08"; sem data → null. */
export function dataBr(texto) {
  const m = String(texto ?? "").match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Texto limpo de um elemento (espaços colapsados). */
export function texto(el) {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function documento(html, url) {
  // Console virtual vazio: os sites trazem CSS que o jsdom não entende e isso só polui o log.
  return new JSDOM(html, { url, virtualConsole: new VirtualConsole() }).window.document;
}

/** Hash estável da lista de arquivos: muda quando entra, sai ou é republicado um arquivo. */
export function assinatura(arquivos) {
  const linhas = [...arquivos].map((a) => JSON.stringify(a)).sort();
  return createHash("sha256").update(linhas.join("\n")).digest("hex").slice(0, 16);
}

/** Erro de leitura: a página respondeu, mas não trouxe versão reconhecível. */
export class LeituraError extends Error {}
