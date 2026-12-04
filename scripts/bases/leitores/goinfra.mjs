// AGETOP / GOINFRA: a página pública lista cada tabela num parágrafo, da mais nova para a mais antiga:
//   "OBRAS CIVIS – TABELA 349 – AGOSTO/2026 – SEM DESONERAÇÃO – Publicada em 09/11/2026."   (Civil)
//   "Custos de Referencial de Serviços – AGOSTO/2026 – Publicada em 04/11/2026."             (Rodoviária)
// seguido dos links de PDF/XLS. O número da tabela vem do texto ou da pasta no CDN (/T345/).
// "NOTA REVISIONAL" traz mês próprio (posterior à tabela) e não é versão: entra só na assinatura.
//
// A pasta do plugin de arquivos (admin-ajax, usada até 12/2026) parou de ser atualizada em
// abril/2026; por isso o leitor usa os parágrafos da página.

import { documento, dataBr, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

const VERSAO = /[–-]\s*([A-Za-zÇç]+)\s*\/\s*(\d{4})\s*[–-].*?Publicad[ao] em\s*(\d{2}\/\d{2}\/\d{4})/i;
const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function interpretarGoinfra(html, url) {
  const doc = documento(html, url);
  const raiz = doc.querySelector("main") ?? doc.body;
  const tabelas = [];
  const notas = [];
  for (const p of raiz.querySelectorAll("p")) {
    const t = texto(p);
    const links = [...p.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => !h.endsWith("#"));
    if (!links.length) continue;
    if (/^NOTA/i.test(t)) {
      notas.push(...links);
      continue;
    }
    const m = t.match(VERSAO);
    const mes = m && mesDoNome(m[1]);
    if (!mes) continue;
    const numero = t.match(/TABELA\s+(\d+)/i)?.[1] ?? links.map((h) => decodeURIComponent(h).match(/\/T(\d+)(?:_[A-Z])?\//)?.[1]).find(Boolean) ?? null;
    tabelas.push({ ano: Number(m[2]), mes, publicadoEm: dataBr(m[3]), numero, links });
  }
  if (!tabelas.length) throw new LeituraError("nenhum parágrafo 'MÊS/AAAA – Publicada em DD/MM/AAAA' com link na página");

  const maior = Math.max(...tabelas.map((t) => t.ano * 100 + t.mes));
  const atuais = tabelas.filter((t) => t.ano * 100 + t.mes === maior);
  const { ano, mes } = atuais[0];
  const numeros = [...new Set(atuais.map((t) => t.numero).filter(Boolean))].sort();
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${NOMES_MES[mes - 1]}/${ano}${numeros.length ? ` (tabela${numeros.length > 1 ? "s" : ""} ${numeros.join(", ")})` : ""}`,
      publicadoEm: atuais.map((t) => t.publicadoEm).filter(Boolean).sort().pop() ?? null,
      arquivos: [...atuais.flatMap((t) => t.links), ...notas],
    }],
    arquivosGerais: [...tabelas.flatMap((t) => t.links), ...notas],
    observacao: notas.length ? `${notas.length} nota(s) revisional(is) na página` : null,
  };
}
