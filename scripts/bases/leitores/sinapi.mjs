// SINAPI (CAIXA): a página de downloads (categoria 888, "SINAPI - Relatórios mensais") monta a
// lista pela API REST do SharePoint do próprio site, que devolve o nome de cada arquivo e a data
// em que foi alterado. Os arquivos seguem "SINAPI-AAAA-MM-formato-xlsx.zip" (às vezes com "_" e
// com sufixo "_Retificacao01"). A versão é o maior AAAA-MM; publicação = primeira data desse mês.

import { LeituraError, referencia } from "../util.mjs";

export const CATEGORIA_SINAPI = 888;
const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const ARQUIVO = /^SINAPI[-_](\d{4})[-_](\d{2})[-_]formato[-_]([a-z]+)(?:[-_]Retificacao(\d+))?\.zip$/i;

/** Endereço da API que a página usa para listar os arquivos da categoria. */
export function urlApiSinapi(origem = "https://www.caixa.gov.br") {
  const filtro = `Categoria/ID eq ${CATEGORIA_SINAPI} and FSObjType eq 0 and OData__ModerationStatus eq 0`;
  const q = new URLSearchParams({
    $select: "Title,Modified,FileLeafRef,Descricao,Categoria/ID",
    $expand: "Categoria",
    $filter: filtro,
    $top: "5000",
  });
  return `${origem}/_api/web/lists/getbytitle('Downloads')/Items?${q.toString().replace(/\+/g, "%20")}`;
}

export function interpretarSinapi(corpo) {
  let resultados;
  try {
    resultados = JSON.parse(corpo)?.d?.results;
  } catch {
    throw new LeituraError("a lista de downloads da CAIXA não veio em JSON");
  }
  if (!Array.isArray(resultados)) throw new LeituraError("a lista de downloads da CAIXA veio sem resultados");

  const arquivos = [];
  for (const r of resultados) {
    const m = String(r.FileLeafRef ?? "").match(ARQUIVO);
    if (!m) continue;
    const mes = Number(m[2]);
    if (mes < 1 || mes > 12) continue;
    arquivos.push({ ano: Number(m[1]), mes, nome: r.FileLeafRef, alterado: String(r.Modified ?? "") });
  }
  if (!arquivos.length) throw new LeituraError("nenhum arquivo 'SINAPI-AAAA-MM-formato-…' na categoria de downloads");

  const maior = Math.max(...arquivos.map((a) => a.ano * 100 + a.mes));
  const atuais = arquivos.filter((a) => a.ano * 100 + a.mes === maior);
  const { ano, mes } = atuais[0];
  const datas = atuais.map((a) => a.alterado.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return {
    itens: [{
      chave: null,
      referencia: referencia(ano, mes),
      rotulo: `${NOMES_MES[mes - 1]}/${ano}`,
      publicadoEm: datas[0] ?? null,
      arquivos: atuais.map((a) => `${a.nome}|${a.alterado}`),
    }],
    // Retificação de um mês anterior troca a lista geral e aparece como "conferir retificação".
    arquivosGerais: arquivos.map((a) => `${a.nome}|${a.alterado}`),
  };
}
