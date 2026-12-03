// AGETOP Civil (GOINFRA): a página carrega a lista de arquivos via admin-ajax.php (WordPress).
// Cada arquivo se chama "OBRAS CIVIS - TABELA 337 - ABRIL-2026 - SEM DESONERAÇÃO - Publicada em 01-07-2026...".
// O mês de referência é diferente da data de publicação; notas revisionais entram na assinatura.

import { documento, dataBr, mesDoNome, referencia, LeituraError } from "../util.mjs";

// Arquivos antigos não trazem "Publicada em"; alguns trazem "- REVISADA".
const NOME_TABELA = /TABELA\s+(\d+)\s*-\s*([A-Za-zÇç]+)\s*-\s*(\d{4})(?:.*?Publicad[ao] em\s*(\d{2}-\d{2}-\d{4}))?/i;

/** Lê da página o endereço do admin-ajax e a pasta (data-base) que o próprio navegador usaria. */
export function configGoinfra(html, url) {
  const doc = documento(html, url);
  const raiz = doc.querySelector(".la-wrap[data-base]");
  const ajax = html.match(/ajaxUrl\s*=\s*'([^']+admin-ajax\.php)'/);
  if (!raiz || !ajax) throw new LeituraError("lista de arquivos (la-wrap / admin-ajax) não encontrada na página");
  return { ajaxUrl: new URL(ajax[1], url).href, base: raiz.getAttribute("data-base") };
}

export function interpretarGoinfra(htmlLista, url) {
  const doc = documento(htmlLista, url);
  const arquivos = [...doc.querySelectorAll("a[href]")]
    .map((a) => a.href)
    .filter((h) => !h.endsWith("#"))
    .map((h) => ({ href: h, nome: decodeURIComponent(new URL(h).pathname.split("/").pop()) }));

  const tabelas = [];
  const notas = [];
  for (const a of arquivos) {
    const m = a.nome.match(NOME_TABELA);
    if (m) {
      const mes = mesDoNome(m[2]);
      if (mes) tabelas.push({ numero: Number(m[1]), ano: Number(m[3]), mes, publicadoEm: dataBr(m[4]), revisada: /revisad/i.test(a.nome), ...a });
    } else if (/nota/i.test(a.nome)) {
      notas.push(a);
    }
  }
  if (!tabelas.length) throw new LeituraError("nenhum arquivo 'TABELA N - MÊS-AAAA' na lista");

  const maior = Math.max(...tabelas.map((t) => t.ano * 100 + t.mes));
  const atuais = tabelas.filter((t) => t.ano * 100 + t.mes === maior);
  const numeros = [...new Set(atuais.map((t) => t.numero))].sort((a, b) => a - b);
  const publicadoEm = atuais.map((t) => t.publicadoEm).filter(Boolean).sort().pop() ?? null;
  const revisada = atuais.some((t) => t.revisada);
  const { ano, mes } = atuais[0];
  const nomeMes = atuais[0].nome.match(NOME_TABELA)[2];
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${nomeMes[0]}${nomeMes.slice(1).toLowerCase()}/${ano} (tabelas ${numeros.join(", ")})${revisada ? " - Revisada" : ""}`,
      publicadoEm,
      arquivos: [...atuais.map((t) => t.href), ...notas.map((n) => n.href)],
    }],
    arquivosGerais: arquivos.map((a) => a.href),
    observacao: notas.length ? `${notas.length} nota(s) na lista` : null,
  };
}
