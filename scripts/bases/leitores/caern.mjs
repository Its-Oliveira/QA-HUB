// CAERN: a página só traz os títulos das categorias ("Tabela de Preços - 2026"); os arquivos vêm da
// API pública do gerenciador de arquivos do site (MZIQ), que o próprio navegador chama ao abrir a página.
// Lemos da página o endereço da API, o id da empresa e as categorias, sem nada fixo no código.

import { mesDoNome, referencia, LeituraError } from "../util.mjs";

export function configCaern(html) {
  const base = html.match(/fmBase\s*=\s*'([^']+)'/)?.[1];
  const empresa = html.match(/fmId\s*=\s*'([0-9a-f-]{36})'/i)?.[1];
  const cats = html.match(/var categories\s*=\s*(\[[\s\S]*?\]);/)?.[1];
  if (!base || !empresa || !cats) throw new LeituraError("configuração da lista de arquivos não encontrada na página");
  if (!base.startsWith("https://")) throw new LeituraError("endereço da API de arquivos não é https");
  let categorias;
  try {
    categorias = JSON.parse(cats).map((c) => c.internal_name).filter(Boolean);
  } catch {
    throw new LeituraError("lista de categorias ilegível");
  }
  const modificada = html.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
  return { base, empresa, categorias, modificada };
}

export function interpretarCaern(respostaArquivos, modificada = null) {
  const docs = respostaArquivos?.data?.document_metas;
  if (!respostaArquivos?.success || !Array.isArray(docs)) throw new LeituraError("resposta da API de arquivos inválida");

  const versoes = docs.filter((d) => d.is_published !== false).map((d) => {
    const m = String(d.file_title ?? "").match(/([A-Za-zçÇ]+)\s*(?:de\s*)?(\d{4})/);
    const mesTitulo = m ? mesDoNome(m[1]) : null;
    const [anoData, mesData] = String(d.file_date ?? "").split("-").map(Number);
    const ano = mesTitulo ? Number(m[2]) : anoData;
    const mes = mesTitulo ?? mesData;
    return { ano, mes, d };
  }).filter((v) => v.ano && v.mes);
  if (!versoes.length) throw new LeituraError("nenhum arquivo com mês/ano reconhecível na API");

  const ultima = versoes.reduce((a, b) => (b.ano * 100 + b.mes > a.ano * 100 + a.mes ? b : a));
  const assinar = (d) => `${d.id}|${d.file_title}|${d.file_size}|${d.file_published_date}`;
  return {
    itens: [{
      chave: null,
      referencia: referencia(ultima.ano, ultima.mes),
      rotulo: ultima.d.file_title,
      publicadoEm: String(ultima.d.file_published_date ?? "").slice(0, 10) || null,
      arquivos: [assinar(ultima.d)],
    }],
    arquivosGerais: versoes.map((v) => assinar(v.d)),
    paginaAtualizadaEm: modificada,
  };
}
