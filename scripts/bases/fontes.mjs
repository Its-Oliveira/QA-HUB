// Fontes do piloto. Só sites públicos, sem login. Cada `coletar` recebe um cliente HTTP
// que já respeita robots.txt e devolve os dados crus para o leitor da fonte.

import { interpretarSicro } from "./leitores/sicro.mjs";
import { interpretarSudecap } from "./leitores/sudecap.mjs";
import { interpretarIopes } from "./leitores/iopes.mjs";
import { interpretarGoinfra } from "./leitores/goinfra.mjs";
import { interpretarDerpr } from "./leitores/derpr.mjs";
import { configCaern, interpretarCaern } from "./leitores/caern.mjs";
import { interpretarSeinfra, tabelaAtualSeinfra, vigenciaSeinfra } from "./leitores/seinfra.mjs";
import { interpretarSiurb } from "./leitores/siurb.mjs";
import { interpretarDersp } from "./leitores/dersp.mjs";
import { interpretarCompesa } from "./leitores/compesa.mjs";
import { interpretarAgesul } from "./leitores/agesul.mjs";
import { interpretarCdhu, URL_COMBO_CDHU } from "./leitores/cdhu.mjs";
// SEDOP, ORSE, EMBASA e SCO-Rio ficam fora daqui: os sites só respondem a acessos do Brasil. A Edge
// Function bases-coletor-br lê as quatro rodando em São Paulo (supabase/functions/_shared/basesBrasil.ts).
// SINAPI: leitor em ./leitores/sinapi.mjs, mas sem automação: a CAIXA nega acesso (403) ao GitHub e
// também à função em São Paulo. Fica na conferência manual.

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
    // Página pública da tabela de obras civis (o antigo /Relatorio-Sintetico-de-Composicoes/118).
    url: "https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes-118/",
    async coletar(http) {
      return interpretarGoinfra(await http.texto(this.url), this.url);
    },
  },
  {
    id: "goinfra-rodoviaria",
    nome: "AGETOP Rodoviária (GOINFRA)",
    // Custo Referencial de Serviços (o antigo /Custo-Referencial-de-Servicos/89).
    url: "https://goias.gov.br/goinfra/obras-rodoviarias/custos-referenciais/projetos-e-consultoria/projetos-e-consultoria-tabelas/obras-rodoviarias-custo-referencial-de-servicos/",
    async coletar(http) {
      return interpretarGoinfra(await http.texto(this.url), this.url);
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
  {
    id: "siurb",
    nome: "SIURB (Prefeitura de SP)",
    url: "https://prefeitura.sp.gov.br/web/obras/w/tabelas_de_custos/355179", // edificações e infra
    async coletar(http) {
      return interpretarSiurb(await http.texto(this.url), this.url);
    },
  },
  {
    id: "dersp",
    nome: "DERSP (TPU)",
    // Só HTTP, em IP fixo: é o destino do botão "Baixar Arquivos" do site do DER-SP.
    url: "http://200.144.30.103/tpu-internet/",
    async coletar(http) {
      return interpretarDersp(await http.texto(this.url), this.url);
    },
  },
  {
    id: "compesa",
    nome: "COMPESA",
    url: "https://servicos.compesa.com.br/engenharia/",
    async coletar(http) {
      return interpretarCompesa(await http.texto(this.url), this.url);
    },
  },
  {
    id: "agesul",
    nome: "AGESUL",
    url: "https://www.agesul.ms.gov.br/informativos/boletins/",
    async coletar(http) {
      return interpretarAgesul(await http.texto(this.url), this.url);
    },
  },
  {
    id: "cdhu",
    nome: "CPOS/CDHU (Boletim)",
    url: "https://app.cdhu.sp.gov.br/boletim/download.php",
    async coletar(http) {
      // Mesma chamada que a tela faz para montar o combo "Versão do Boletim" (sem desoneração).
      const corpo = await http.texto(URL_COMBO_CDHU, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "desonera=1",
      });
      return interpretarCdhu(corpo);
    },
  },
];
