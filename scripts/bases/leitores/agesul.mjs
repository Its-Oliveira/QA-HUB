// AGESUL (MS): a página de boletins lista blocos .boletim-info com título ("Boletim Junho 2026 com
// Desoneração", "Boletim de Serviços Agesul Janeiro 2026 sem Desoneração"), data e link
// a.btn-visualizar para o PDF. A versão é o maior (ano, mês) entre os títulos; é semestral.

import { documento, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const MES_ANO = /\b([A-Za-zçÇ]+)\s+(?:de\s+)?(\d{4})\b/g;

export function interpretarAgesul(html, url) {
  const doc = documento(html, url);
  const boletins = [];
  for (const bloco of doc.querySelectorAll(".boletim-info")) {
    const titulo = texto(bloco.querySelector("h2"));
    const href = bloco.querySelector("a.btn-visualizar[href], a[href$='.pdf']")?.href;
    const achado = [...titulo.matchAll(MES_ANO)].map((m) => ({ mes: mesDoNome(m[1]), ano: Number(m[2]) })).find((x) => x.mes);
    if (achado && href) boletins.push({ ...achado, titulo, href });
  }
  if (!boletins.length) throw new LeituraError("nenhum boletim '<mês> <ano>' com link na página");

  const maior = Math.max(...boletins.map((b) => b.ano * 100 + b.mes));
  const atuais = boletins.filter((b) => b.ano * 100 + b.mes === maior);
  const { ano, mes } = atuais[0];
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${NOMES_MES[mes - 1]}/${ano}`,
      publicadoEm: null,
      arquivos: atuais.map((b) => b.href),
    }],
    arquivosGerais: boletins.map((b) => b.href),
  };
}
