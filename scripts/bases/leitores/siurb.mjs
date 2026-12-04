// SIURB e SIURB INFRA (Prefeitura de SP, SIURB/Obras): uma página para as duas bases.
// "Data-Base: Julho de 2026" no subtítulo; a frase "publicadas no dia 16 de setembro de 2026, com
// rerratificação publicada no dia 1 de outubro de 2026" dá a publicação. Os arquivos da data-base
// atual com "-edif-" são da SIURB (edificações) e com "-infra-", da SIURB INFRA. O número no fim do
// nome ("-1-xls" → "-2-xls") sobe a cada revisão e muda a assinatura.

import { documento, mesDoNome, normalizar, referencia, texto, LeituraError } from "../util.mjs";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/** "16 de setembro de 2026" → "2026-09-16". */
export function dataPorExtenso(t) {
  const m = String(t ?? "").match(/(\d{1,2})º?\s+de\s+([A-Za-zçÇ]+)\s+de\s+(\d{4})/i);
  const mes = m && mesDoNome(m[2]);
  return mes ? `${m[3]}-${String(mes).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

export function interpretarSiurb(html, url) {
  const doc = documento(html, url);
  const sub = texto(doc.querySelector(".psp-agencies-content__subtitle")).replace(/ /g, " ");
  const m = sub.match(/Data-?Base:?\s*([A-Za-zçÇ]+)\s+(?:de\s+)?(\d{4})/i);
  const mes = m && mesDoNome(m[1]);
  if (!mes) throw new LeituraError(`subtítulo "Data-Base: <mês> de <ano>" não encontrado (lido: "${sub.slice(0, 60)}")`);
  const ano = Number(m[2]);

  const corpo = texto(doc.body).replace(/ /g, " ");
  const frase = corpo.match(/publicadas? no dia ([^.]*)/i)?.[1] ?? "";
  const datas = frase.split(/,/).map(dataPorExtenso).filter(Boolean).sort();
  const publicadoEm = datas.pop() ?? null;

  const documentos = [...doc.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => h.includes("/documents/d/obras/"));
  // A página também lista data-bases anteriores: fica só o que cita o mês atual ("julho-2026", "jul26", "jul-26").
  const nome = normalizar(NOMES_MES[mes - 1]);
  const doMes = new RegExp(`(?:${nome}|${nome.slice(0, 3)})-?(?:${ano}|${String(ano).slice(2)})(?:-|$)`);
  const atuais = documentos.filter((h) => doMes.test(h.split("/").pop()));
  const item = (chave, marca) => {
    const arquivos = atuais.filter((h) => h.includes(marca));
    if (!arquivos.length) throw new LeituraError(`nenhum arquivo "${marca}" de ${NOMES_MES[mes - 1]}/${ano} na página`);
    return { chave, referencia: referencia(ano, mes), rotulo: `${NOMES_MES[mes - 1]}/${ano}`, publicadoEm, arquivos };
  };
  return {
    itens: [item("edif", "-edif-"), item("infra", "-infra-")],
    arquivosGerais: documentos,
    observacao: datas.length ? `rerratificada em ${publicadoEm.split("-").reverse().join("/")}` : null,
  };
}
