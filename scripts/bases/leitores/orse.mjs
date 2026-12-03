// ORSE (CEHOP-SE): a página inicial avisa "Liberada a base de dados do mês de Setembro do ORSE"
// com o link do arquivo da base, no formato downloads/AAAAMMDD-NN.ORSE (NN = revisão).
// O site não informa data de publicação.

import { documento, referencia, texto, LeituraError } from "../util.mjs";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const ARQUIVO = /downloads\/(\d{4})(\d{2})\d{2}-(\d{2})\.ORSE$/i;

export function interpretarOrse(html, url) {
  const doc = documento(html, url);
  const bases = [];
  for (const a of doc.querySelectorAll("a[href]")) {
    const m = a.getAttribute("href").match(ARQUIVO);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) bases.push({ ano: Number(m[1]), mes: Number(m[2]), arquivo: a.getAttribute("href") });
  }
  if (!bases.length) throw new LeituraError("nenhum link 'downloads/AAAAMMDD-NN.ORSE' na página inicial");

  const maior = Math.max(...bases.map((b) => b.ano * 100 + b.mes));
  const atuais = bases.filter((b) => b.ano * 100 + b.mes === maior);
  const { ano, mes } = atuais[0];
  const aviso = texto(doc.body).match(/Liberada a base de dados do m[eê]s de ([A-Za-zçÇ]+)/i)?.[1] ?? null;
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${NOMES_MES[mes - 1]}/${ano}`,
      publicadoEm: null,
      arquivos: atuais.map((b) => b.arquivo),
    }],
    arquivosGerais: bases.map((b) => b.arquivo),
    observacao: aviso && aviso.toLowerCase() !== NOMES_MES[mes - 1].toLowerCase() ? `aviso da página fala em ${aviso}` : null,
  };
}
