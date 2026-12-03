// IOPES (DER-ES): acordeões "TABELA REFERENCIAL DE SERVIÇOS - OBRAS - AAAA" com tabela
// Conteúdo | Atualização | Formato | Tamanho. O mês vem da sigla no fim do nome (JAN, FEV, ...),
// porque o "AAAA-MM" do nome do arquivo às vezes fica parado (ex.: "2026-05 - SET").

import { documento, dataBr, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

export function interpretarIopes(html, url) {
  const doc = documento(html, url);
  const linhas = [];
  for (const item of doc.querySelectorAll(".accordion-item")) {
    const titulo = texto(item.querySelector(".accordion-header, h2, h3"));
    const mAno = titulo.match(/OBRAS\s*-\s*(\d{4})\s*$/i);
    if (!mAno) continue;
    const ano = Number(mAno[1]);
    for (const tr of item.querySelectorAll("tbody tr, tr")) {
      const tds = tr.querySelectorAll("td");
      if (tds.length < 2) continue;
      const nome = texto(tds[0]);
      const mMes = nome.replace(/\.(zip|rar|pdf|xlsx?)$/i, "").match(/-\s*([A-Za-zÇç]{3})\s*$/);
      const mes = mMes ? mesDoNome(mMes[1]) : null;
      const href = tr.querySelector("a[href]")?.href ?? null;
      linhas.push({ ano, mes, nome, atualizacao: dataBr(texto(tds[1])), href });
    }
  }
  const validas = linhas.filter((l) => l.mes);
  if (!validas.length) throw new LeituraError("nenhuma linha de 'TABELA REFERENCIAL ... OBRAS - AAAA' com mês reconhecível");

  const ultima = validas.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  const sigla = ultima.nome.replace(/\.(zip|rar)$/i, "").match(/([A-Za-zÇç]{3})\s*$/)[1].toUpperCase();
  return {
    itens: [{
      chave: null,
      referencia: referencia(ultima.ano, ultima.mes),
      rotulo: `${sigla}/${ultima.ano}`,
      publicadoEm: ultima.atualizacao,
      arquivos: [`${ultima.nome}|${ultima.atualizacao}|${ultima.href}`],
    }],
    arquivosGerais: linhas.map((l) => `${l.nome}|${l.atualizacao}|${l.href}`),
  };
}
