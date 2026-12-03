// EMBASA: o menu "Semestres" (Fornecedores) lista uma página por tabela ("2026.1", "2026", "2025.1"...).
// Cada página começa com "TABELA DE REFERÊNCIA DE PREÇOS – EMBASA (DATA BASE – JUNHO 2026)" e lista
// os arquivos, que ganham sufixo "-R2" quando revisados. Lemos as páginas do ano mais recente do menu
// e ficamos com a maior data base. O site não informa data de publicação.

import { documento, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

const DATA_BASE = /DATA\s+BASE\s*[–-]\s*([A-Za-zçÇ]+)\s*(?:DE\s+)?(\d{4})/i;

/** Páginas do menu "Semestres" cujo rótulo é do ano mais recente. */
export function paginasEmbasa(html, url) {
  const doc = documento(html, url);
  const titulo = [...doc.querySelectorAll("a")].find((a) => /^semestres$/i.test(texto(a)));
  const menu = titulo?.parentElement?.querySelector("ul");
  if (!menu) throw new LeituraError("menu 'Semestres' não encontrado na página da EMBASA");
  const paginas = [...menu.querySelectorAll("a[href]")]
    .map((a) => ({ rotulo: texto(a), href: a.href, ano: Number(texto(a).match(/^(\d{4})/)?.[1]) }))
    .filter((p) => p.ano);
  if (!paginas.length) throw new LeituraError("menu 'Semestres' sem páginas de tabela");
  const ano = Math.max(...paginas.map((p) => p.ano));
  return paginas.filter((p) => p.ano === ano);
}

/** Data base e arquivos de uma página de tabela. */
export function interpretarPaginaEmbasa(html, url) {
  const doc = documento(html, url);
  const m = texto(doc.body).match(DATA_BASE);
  const mes = m ? mesDoNome(m[1]) : null;
  if (!mes) throw new LeituraError(`página ${new URL(url).pathname} sem 'DATA BASE – MÊS AAAA'`);
  const arquivos = [...doc.querySelectorAll("a[href*='/documents/']")].map((a) => `${texto(a)}|${a.getAttribute("href")}`);
  return { ano: Number(m[2]), mes, nomeMes: m[1], arquivos };
}

export function juntarEmbasa(paginas) {
  if (!paginas.length) throw new LeituraError("nenhuma página de tabela lida");
  const maior = paginas.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  const nome = maior.nomeMes.charAt(0).toUpperCase() + maior.nomeMes.slice(1).toLowerCase();
  return {
    itens: [{
      chave: null,
      referencia: referencia(maior.ano, maior.mes),
      rotulo: `${nome}/${maior.ano}`,
      publicadoEm: null,
      arquivos: maior.arquivos,
    }],
    arquivosGerais: paginas.flatMap((p) => p.arquivos),
  };
}
