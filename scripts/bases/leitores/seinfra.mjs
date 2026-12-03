// SEINFRA-CE: a versão é o número da tabela ("Tabela 028 Sem Desoneração"), não um mês.
// A página de tabelas anteriores dá a vigência de cada uma ("028 ... 24/10/2023 atual").
// Como o QA Hub guarda a versão como AAAA-MM, a referência é o mês do início da vigência
// e o rótulo leva o número da tabela ("Tabela 028").

import { dataBr, documento, texto, LeituraError } from "../util.mjs";

/** Número da tabela atual (sem desoneração) e os links das tabelas, na página "Tabela de Custos". */
export function tabelaAtualSeinfra(html, url) {
  const doc = documento(html, url);
  const links = [...doc.querySelectorAll("a[href]")].map((a) => ({ t: texto(a), href: a.href }));
  const atual = links.map((l) => l.t.match(/^Tabela\s+(\d{3}[A-Z]?)\s+Sem\s+Desonera/i)?.[1]).find(Boolean);
  if (!atual) throw new LeituraError("link 'Tabela NNN Sem Desoneração' não encontrado");
  return { atual, arquivos: links.filter((l) => /^Tabela\s+\d/i.test(l.t)).map((l) => `${l.t}|${l.href}`) };
}

/** Vigência da tabela na página de tabelas anteriores. */
export function vigenciaSeinfra(html, url, numero) {
  const doc = documento(html, url);
  for (const tr of doc.querySelectorAll("tr")) {
    const celulas = [...tr.querySelectorAll("td")].map(texto);
    if (celulas[0] !== numero) continue;
    const inicio = dataBr(celulas.find((c) => /\d{2}\/\d{2}\/\d{4}/.test(c)));
    if (inicio) return inicio;
  }
  throw new LeituraError(`vigência da tabela ${numero} não encontrada nas tabelas anteriores`);
}

export function interpretarSeinfra({ atual, arquivos }, inicioVigencia) {
  return {
    itens: [{
      chave: null,
      referencia: inicioVigencia.slice(0, 7),
      rotulo: `Tabela ${atual}`,
      publicadoEm: inicioVigencia,
      arquivos,
    }],
    arquivosGerais: arquivos,
  };
}
