// Fontes do piloto. Só sites públicos, sem login. Cada `coletar` recebe um cliente HTTP
// que já respeita robots.txt e devolve os dados crus para o leitor da fonte.

import { interpretarSicro } from "./leitores/sicro.mjs";
import { interpretarSudecap } from "./leitores/sudecap.mjs";
import { interpretarIopes } from "./leitores/iopes.mjs";
import { configGoinfra, interpretarGoinfra } from "./leitores/goinfra.mjs";
import { interpretarDerpr } from "./leitores/derpr.mjs";
import { configCaern, interpretarCaern } from "./leitores/caern.mjs";
import { interpretarOrse } from "./leitores/orse.mjs";
import { interpretarPaginaEmbasa, juntarEmbasa, paginasEmbasa } from "./leitores/embasa.mjs";
import { interpretarSeinfra, tabelaAtualSeinfra, vigenciaSeinfra } from "./leitores/seinfra.mjs";
// SINAPI: leitor pronto em ./leitores/sinapi.mjs, mas fora da rodada: a CAIXA nega acesso (403)
// aos servidores do GitHub. Fica para conferência manual.

const SICRO = "https://www.gov.br/dnit/pt-br/assuntos/planejamento-e-pesquisa/custos-referenciais/sistemas-de-custos/sicro/relatorios/relatorios-sicro";

export const FONTES = [
  {
    id: "sicro-sudeste",
    nome: "SICRO (Sudeste)",
    url: `${SICRO}/sudeste/sudeste`,
    async coletar(http) {
      return interpretarSicro(await http.texto(this.url), this.url, "sudeste");
    },
  },
  {
    id: "sudecap",
    nome: "SUDECAP",
    url: "https://prefeitura.pbh.gov.br/sudecap/tabela-de-precos",
    async coletar(http) {
      return interpretarSudecap(await http.texto(this.url), this.url);
    },
  },
  {
    id: "iopes",
    nome: "IOPES (DER-ES)",
    url: "https://der.es.gov.br/referencial-de-precos-edificacoes",
    async coletar(http) {
      return interpretarIopes(await http.texto(this.url), this.url);
    },
  },
  {
    id: "goinfra-civil",
    nome: "AGETOP Civil (GOINFRA)",
    // O endereço antigo (www.goinfra.go.gov.br/Relatorio-Sintetico-de-Composicoes/118) redireciona para cá.
    url: "https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes/",
    async coletar(http) {
      const { ajaxUrl, base } = configGoinfra(await http.texto(this.url), this.url);
      const form = new URLSearchParams({ action: "la_load_folder", rel: "arquivos", level: "2", page: "1", per: "100", ord: "desc", base });
      return interpretarGoinfra(await http.texto(ajaxUrl, { method: "POST", body: form }), ajaxUrl);
    },
  },
  {
    id: "derpr",
    nome: "DERPR",
    url: "https://www.der.pr.gov.br/Pagina/Normas-e-Custos-Rodoviarios",
    async coletar(http) {
      return interpretarDerpr(await http.texto(this.url), this.url);
    },
  },
  {
    id: "caern",
    nome: "CAERN",
    url: "https://www.caern.com.br/servicos/tabela-de-precos/",
    async coletar(http) {
      const cfg = configCaern(await http.texto(this.url));
      const json = { "Content-Type": "application/json" };
      const anosUrl = `${cfg.base}/company/${cfg.empresa}/categoryInternalName/document/language/years`;
      const anos = JSON.parse(await http.texto(anosUrl, {
        method: "POST", headers: json, body: JSON.stringify({ categoryInternalNames: cfg.categorias, language_code: "pt_BR" }),
      }));
      const ano = Math.max(...(anos?.data ?? []).map(Number).filter(Boolean));
      if (!Number.isFinite(ano)) return interpretarCaern(null);
      const arquivosUrl = `${cfg.base}/company/${cfg.empresa}/filter/categories/year/meta`;
      const arquivos = JSON.parse(await http.texto(arquivosUrl, {
        method: "POST", headers: json, body: JSON.stringify({ year: ano, categories: cfg.categorias, language: "pt_BR", published: true }),
      }));
      return interpretarCaern(arquivos, cfg.modificada);
    },
  },
  {
    id: "orse",
    nome: "ORSE",
    url: "https://orse.cehop.se.gov.br/",
    async coletar(http) {
      return interpretarOrse(await http.texto(this.url), this.url);
    },
  },
  {
    id: "embasa",
    nome: "EMBASA",
    url: "https://www.embasa.ba.gov.br/", // o menu "Semestres" está no cabeçalho de todas as páginas
    async coletar(http) {
      const paginas = paginasEmbasa(await http.texto(this.url), this.url);
      const lidas = [];
      for (const p of paginas) lidas.push(interpretarPaginaEmbasa(await http.texto(p.href), p.href));
      return juntarEmbasa(lidas);
    },
  },
  {
    // O servidor não envia o certificado intermediário: o workflow aponta NODE_EXTRA_CA_CERTS
    // para scripts/bases/certificados/intermediarios.pem (rodada local precisa do mesmo).
    id: "seinfra",
    nome: "SEINFRA-CE",
    url: "https://www.ce.gov.br/seinfra/tabela-de-custos/",
    async coletar(http) {
      const tabela = tabelaAtualSeinfra(await http.texto(this.url), this.url);
      const anteriores = "https://www.ce.gov.br/seinfra/tabela-de-custos-2/anteriores-old/";
      return interpretarSeinfra(tabela, vigenciaSeinfra(await http.texto(anteriores), anteriores, tabela.atual));
    },
  },
];
