// Leitura mínima de robots.txt: grupo do nosso agente (ou "*"), Allow/Disallow com
// curingas "*" e "$", e a regra mais longa vence (empate favorece Allow), como no RFC 9309.

/** Separa o robots.txt em grupos { agentes, regras }. */
export function parseRobots(texto) {
  const grupos = [];
  let atual = null;
  let lendoAgentes = false;
  for (const bruta of String(texto ?? "").split(/\r?\n/)) {
    const linha = bruta.replace(/#.*/, "").trim();
    const m = linha.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const campo = m[1].toLowerCase();
    const valor = m[2].trim();
    if (campo === "user-agent") {
      if (!lendoAgentes) {
        atual = { agentes: [], regras: [] };
        grupos.push(atual);
      }
      atual.agentes.push(valor.toLowerCase());
      lendoAgentes = true;
    } else if ((campo === "allow" || campo === "disallow") && atual) {
      lendoAgentes = false;
      if (valor) atual.regras.push({ permitir: campo === "allow", padrao: valor });
    } else {
      lendoAgentes = false;
    }
  }
  return grupos;
}

function casa(padrao, caminho) {
  const ancorado = padrao.endsWith("$");
  const corpo = (ancorado ? padrao.slice(0, -1) : padrao)
    .split("*")
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp("^" + corpo + (ancorado ? "$" : "")).test(caminho);
}

/** true se o robots.txt permite que `agente` acesse `url`. */
export function robotsPermite(texto, url, agente) {
  const grupos = parseRobots(texto);
  const nome = agente.toLowerCase();
  const especificos = grupos.filter((g) => g.agentes.some((a) => a !== "*" && nome.includes(a)));
  const aplicaveis = especificos.length ? especificos : grupos.filter((g) => g.agentes.includes("*"));
  const regras = aplicaveis.flatMap((g) => g.regras);

  const u = new URL(url);
  const caminho = decodeURIComponent(u.pathname) + u.search;
  let melhor = null;
  for (const r of regras) {
    if (!casa(r.padrao, caminho)) continue;
    if (!melhor || r.padrao.length > melhor.padrao.length || (r.padrao.length === melhor.padrao.length && r.permitir)) {
      melhor = r;
    }
  }
  return melhor ? melhor.permitir : true;
}
