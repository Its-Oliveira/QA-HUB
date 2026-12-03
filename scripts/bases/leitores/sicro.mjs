// SICRO (DNIT): uma página por região, com links /<regiao>/<estado>/<ano>/<mes>/<mes-ano>[-revisado].
// A versão de cada estado é o link mais recente; "Revisado" conta como versão posterior ao mesmo mês.

import { documento, dataBr, mesDoNome, referencia, LeituraError } from "../util.mjs";

const UF = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE",
  "distrito-federal": "DF", "espirito-santo": "ES", goias: "GO", maranhao: "MA",
  "mato-grosso": "MT", "mato-grosso-do-sul": "MS", "minas-gerais": "MG", para: "PA",
  paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI", "rio-de-janeiro": "RJ",
  "rio-grande-do-norte": "RN", "rio-grande-do-sul": "RS", rondonia: "RO", roraima: "RR",
  "santa-catarina": "SC", "sao-paulo": "SP", sergipe: "SE", tocantins: "TO",
};

const NOME_MES = ["", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
  "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function interpretarSicro(html, url, regiao) {
  const doc = documento(html, url);
  const raiz = doc.querySelector("#main-content, main") ?? doc.body;
  const padrao = new RegExp(`/${regiao}/([a-z-]+)/(\\d{4})/([a-z-]+)/([^/?#]+)/?$`);

  const porEstado = new Map();
  for (const a of raiz.querySelectorAll("a[href]")) {
    const m = new URL(a.href).pathname.match(padrao);
    if (!m) continue;
    const [, slug, ano, mesSlug, final] = m;
    const mes = mesDoNome(mesSlug.replace(/-/g, ""));
    const uf = UF[slug];
    if (!mes || !uf) continue;
    const revisado = /revisad/.test(final);
    const lista = porEstado.get(uf) ?? [];
    lista.push({ ano: Number(ano), mes, revisado, href: a.href });
    porEstado.set(uf, lista);
  }
  if (!porEstado.size) throw new LeituraError(`nenhum link de relatório da região "${regiao}" encontrado`);

  const itens = [...porEstado.entries()].map(([uf, lista]) => {
    const ordem = (v) => v.ano * 1000 + v.mes * 10 + (v.revisado ? 1 : 0);
    const ultima = lista.reduce((a, b) => (ordem(b) > ordem(a) ? b : a));
    return {
      chave: uf,
      referencia: referencia(ultima.ano, ultima.mes),
      rotulo: `${NOME_MES[ultima.mes]}/${ultima.ano}${ultima.revisado ? " - Revisado" : ""}`,
      publicadoEm: null,
      arquivos: [ultima.href],
    };
  }).sort((a, b) => a.chave.localeCompare(b.chave));

  const atualizado = raiz.querySelector(".documentModified, .documentByLine")?.textContent ?? raiz.textContent;
  const m = atualizado.match(/Atualizado em\s*(\d{2}\/\d{2}\/\d{4})/);
  return {
    itens,
    arquivosGerais: [...porEstado.values()].flat().map((v) => v.href),
    paginaAtualizadaEm: m ? dataBr(m[1]) : null,
  };
}
