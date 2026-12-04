// DERSP (TPU): o sistema tpu-internet (para onde aponta o botão "Baixar Arquivos" do DER-SP) lista as
// tabelas num <select id="cboTPU">, da mais nova para a mais antiga: value "TPU_07_2026.zip", texto
// "31/07/2026". A página não informa data de publicação nem revisão (o nome do zip não muda).

import { documento, referencia, texto, LeituraError } from "../util.mjs";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function interpretarDersp(html, url) {
  const doc = documento(html, url);
  const tabelas = [...doc.querySelectorAll("select#cboTPU option")]
    .map((o) => ({ arquivo: o.getAttribute("value") ?? "", data: texto(o) }))
    .map((o) => ({ ...o, m: o.arquivo.match(/^TPU_(\d{2})_(\d{4})\.zip$/i) }))
    .filter((o) => o.m && Number(o.m[1]) >= 1 && Number(o.m[1]) <= 12)
    .map((o) => ({ arquivo: o.arquivo, data: o.data, ano: Number(o.m[2]), mes: Number(o.m[1]) }));
  if (!tabelas.length) throw new LeituraError("nenhuma opção 'TPU_MM_AAAA.zip' em select#cboTPU");

  const atual = tabelas.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  return {
    itens: [{
      chave: null,
      referencia: referencia(atual.ano, atual.mes),
      rotulo: `${NOMES_MES[atual.mes - 1]}/${atual.ano}`,
      publicadoEm: null,
      arquivos: [`${atual.arquivo} ${atual.data}`],
    }],
    arquivosGerais: tabelas.map((t) => `${t.arquivo} ${t.data}`),
  };
}
