// COMPESA: a página de engenharia traz só a tabela de custos vigente, em links
// /wp-content/uploads/AAAA/MM/T.C.-2026.DB-10.2026_….pdf|xlsx. "DB-MM.AAAA" é a data-base; a pasta de
// upload dá o mês da publicação. Revisões ganham sufixo ("-rev01", "-1-39") e mudam a assinatura.
// A linha do tempo da página está parada e é ignorada.

import { referencia, documento, LeituraError } from "../util.mjs";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const ARQUIVO = /\/uploads\/(\d{4})\/(\d{2})\/T\.?C\.?-?\d{4}\.DB-(\d{2})\.(\d{4})_/i;

export function interpretarCompesa(html, url) {
  const doc = documento(html, url);
  const tabelas = [];
  for (const a of doc.querySelectorAll("a[href]")) {
    const m = a.href.match(ARQUIVO);
    if (m && Number(m[3]) >= 1 && Number(m[3]) <= 12) tabelas.push({ href: a.href, ano: Number(m[4]), mes: Number(m[3]), upload: `${m[1]}-${m[2]}` });
  }
  if (!tabelas.length) throw new LeituraError("nenhum link 'T.C.AAAA.DB-MM.AAAA_…' na página");

  const maior = Math.max(...tabelas.map((t) => t.ano * 100 + t.mes));
  const atuais = tabelas.filter((t) => t.ano * 100 + t.mes === maior);
  const { ano, mes } = atuais[0];
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${NOMES_MES[mes - 1]}/${ano}`,
      publicadoEm: null,
      arquivos: atuais.map((t) => t.href),
    }],
    arquivosGerais: tabelas.map((t) => t.href),
    observacao: `arquivos enviados em ${[...new Set(atuais.map((t) => t.upload))].sort().pop().split("-").reverse().join("/")}`,
  };
}
