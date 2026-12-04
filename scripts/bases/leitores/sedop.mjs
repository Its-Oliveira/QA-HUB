// SEDOP (hoje SEOP-PA): a página "planilha-de-custo-0" é só texto formatado, em ordem: um bloco com o
// ano ("2026"), um com o mês ("Outubro" ou "Maio:") e os links "Planilha de custo" e "CCU".
// A versão é o último par (ano, mês) que tem link. A cópia "/planilha-de-custo" (sem -0) está parada.

import { documento, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function interpretarSedop(html, url) {
  const doc = documento(html, url);
  const corpo = doc.querySelector("article .field-name-body, article") ?? doc.body;
  // Blocos folha (p ou div sem p/div dentro), na ordem do documento.
  const blocos = [...corpo.querySelectorAll("p, div")].filter((el) => !el.querySelector("p, div"));
  const versoes = [];
  let ano = null;
  let mes = null;
  for (const b of blocos) {
    const t = texto(b).replace(/ /g, " ").replace(/:$/, "").trim();
    const links = [...b.querySelectorAll("a[href]")].map((a) => a.href);
    if (/^\d{4}$/.test(t)) {
      ano = Number(t);
      mes = null;
    } else if (!links.length && mesDoNome(t)) {
      mes = mesDoNome(t);
    } else if (links.length && ano && mes) {
      const v = versoes.find((x) => x.ano === ano && x.mes === mes) ?? versoes[versoes.push({ ano, mes, links: [] }) - 1];
      v.links.push(...links);
    }
  }
  if (!versoes.length) throw new LeituraError("nenhum bloco ano → mês → link de planilha na página");

  const atual = versoes.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  return {
    itens: [{
      chave: null,
      referencia: referencia(atual.ano, atual.mes),
      rotulo: `${NOMES_MES[atual.mes - 1]}/${atual.ano}`,
      publicadoEm: null,
      arquivos: atual.links,
    }],
    arquivosGerais: versoes.flatMap((v) => v.links),
  };
}
