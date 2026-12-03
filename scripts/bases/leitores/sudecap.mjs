// SUDECAP (PBH): blocos em sequência "Ano AAAA" → mês → "Publicado em dd/mm/aaaa [- retificado em ...]" → links.
// Os nomes dos arquivos nem sempre trazem o mês, por isso a versão vem do texto da página.

import { documento, dataBr, mesDoNome, referencia, texto, LeituraError } from "../util.mjs";

export function interpretarSudecap(html, url) {
  const doc = documento(html, url);
  doc.querySelectorAll("script, style, nav, header, footer").forEach((e) => e.remove());
  const raiz = doc.body;

  const blocos = [];
  let ano = null;
  let atual = null;
  for (const el of raiz.querySelectorAll("h1, h2, h3, h4, h5, h6, p, li, a[href]")) {
    if (el.tagName === "A") {
      if (atual) atual.arquivos.push(el.href);
      continue;
    }
    const t = texto(el);
    const mAno = t.match(/^Ano\s+(\d{4})$/i);
    if (mAno) {
      ano = Number(mAno[1]);
      atual = null;
      continue;
    }
    if (!ano) continue;
    const mes = /^H[1-6]$/.test(el.tagName) && t.length <= 12 ? mesDoNome(t) : null;
    if (mes) {
      atual = { ano, mes, nomeMes: t, publicadoEm: null, retificadoEm: null, arquivos: [] };
      blocos.push(atual);
      continue;
    }
    if (!atual) continue;
    const pub = t.match(/Publicad[oa] em\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (pub && !atual.publicadoEm) atual.publicadoEm = dataBr(pub[1]);
    for (const r of t.matchAll(/retificad[oa] em\s*(\d{2}\/\d{2}\/\d{4})/gi)) {
      const d = dataBr(r[1]);
      if (!atual.retificadoEm || d > atual.retificadoEm) atual.retificadoEm = d;
    }
  }

  const validos = blocos.filter((b) => b.publicadoEm || b.arquivos.length);
  if (!validos.length) throw new LeituraError("nenhum bloco 'Ano / mês / Publicado em' reconhecido");

  const ultimo = validos.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  return {
    itens: [{
      chave: null,
      referencia: referencia(ultimo.ano, ultimo.mes),
      rotulo: `${ultimo.nomeMes}/${ultimo.ano}${ultimo.retificadoEm ? ` (retificada em ${ultimo.retificadoEm})` : ""}`,
      publicadoEm: ultimo.retificadoEm ?? ultimo.publicadoEm,
      arquivos: [...ultimo.arquivos, `publicado:${ultimo.publicadoEm}`, `retificado:${ultimo.retificadoEm}`],
    }],
    arquivosGerais: validos.flatMap((b) => [`${b.ano}-${b.mes}:${b.publicadoEm}:${b.retificadoEm}`, ...b.arquivos]),
  };
}
