// DERPR: seção "Referencial de Preços de Serviços" com links "Referencial de Custos - Agosto 2026 - Com Desoneração".
// A página também lista portarias e instruções normativas, que não são versão de base: só olhamos esses links.
// A pasta do upload (/documento/AAAA-MM/) indica quando o arquivo foi publicado.

import { documento, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

const REFERENCIAL = /Referencial de Custos\s*-\s*([A-Za-zçÇ]+)\s*(\d{4})/i;
const ACESSORIOS = /Referencial de Custos|Custos Indiretos|BDI|Delibera|Informativo|Encargos/i;

export function interpretarDerpr(html, url) {
  const doc = documento(html, url);
  const raiz = doc.querySelector("#main-content, main") ?? doc.body;
  const links = [...raiz.querySelectorAll("a[href]")].map((a) => ({ t: texto(a), href: a.href }));

  const versoes = [];
  for (const l of links) {
    const m = l.t.match(REFERENCIAL);
    const mes = m ? mesDoNome(m[1]) : null;
    if (!mes) continue;
    const pasta = l.href.match(/\/documento\/(\d{4}-\d{2})\//);
    versoes.push({ ano: Number(m[2]), mes, nomeMes: m[1], pasta: pasta?.[1] ?? null, ...l });
  }
  if (!versoes.length) throw new LeituraError("nenhum link 'Referencial de Custos - Mês AAAA' encontrado");

  const maior = Math.max(...versoes.map((v) => v.ano * 100 + v.mes));
  const atuais = versoes.filter((v) => v.ano * 100 + v.mes === maior);
  const { ano, mes, nomeMes } = atuais[0];
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${nomeMes}/${ano}`,
      publicadoEm: atuais.map((v) => v.pasta).filter(Boolean).sort().pop() ?? null,
      arquivos: atuais.map((v) => `${v.t}|${v.href}`),
    }],
    arquivosGerais: links.filter((l) => ACESSORIOS.test(l.t)).map((l) => `${l.t}|${l.href}`),
  };
}
