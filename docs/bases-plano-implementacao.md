# Plano de implementação das bases restantes

Pesquisa feita em 04/12/2026, com o mesmo User-Agent do coletor, poucas visitas por site, respeitando o robots.txt e sem contornar bloqueio. O acesso pelo GitHub foi testado com o workflow manual **Bases de preços - sondagem de fontes** (execução 47399485829), que visita cada página uma vez.

## Situação em 04/12/2026 (depois do lote 1)

- **Feito:** a AGETOP Civil passou a ler a página pública (Tabela 349, Agosto/2026). O lote 1 entrou: SIURB, SIURB INFRA, DERSP, COMPESA, AGESUL e SEDOP. A **AGETOP Rodoviária** entrou junto, porque a planilha da equipe aponta para o antigo `/Custo-Referencial-de-Servicos/89`, que é a série "Custo Referencial de Serviços" (T345). O Lovable precisa cadastrar as fontes novas: veja `docs/bases-lote1-lovable.md`.
- **CPOS/CDHU:** a planilha usa o boletim da CDHU com login. Fica na conferência manual.
- **SEDOP:** a planilha aponta para `/planilha-de-custo`, que é a cópia parada em março/2026. O coletor usa `/planilha-de-custo-0`.

## Resumo (pesquisa inicial)

Hoje o coletor lê 9 fontes. 7 funcionam no GitHub: SICRO, SUDECAP, IOPES, AGETOP Civil, DERPR, CAERN e SEINFRA. ORSE e EMBASA foram bloqueadas pelo GitHub.

| Grupo | Bases | O que fazer |
| --- | --- | --- |
| **Prontas para entrar**: respondem ao GitHub e têm versão pública clara | SIURB, SIURB INFRA, DERSP, COMPESA, AGESUL, SEDOP | Criar o leitor (lote 1) |
| **Respondem, mas precisam de uma decisão** | AGETOP Rodoviária (qual série?), CPOS → CDHU (é a mesma base?) | Confirmar no OrçaFascio e depois criar o leitor |
| **Bloqueiam o GitHub**: funcionam de uma rede brasileira comum | CPOS, SCO-Rio, EMOP (indício), além de SINAPI, ORSE e EMBASA | Conferência manual, ou runner próprio se o time decidir |
| **Só com login ou assinatura** | FDE, SBC, SETOP (SICOR-MG), EMOP (boletim) | Conferência manual; ver se há canal com o fornecedor |
| **Sem fonte online** | CAEMA | Conferência manual eventual |

**Achado importante sobre uma fonte que já roda:** o leitor da **AGETOP Civil** lê a pasta do plugin de arquivos, que está defasada. Ele mostra *Abril/2026 (tabelas 336 e 337)*, mas a página pública já traz a **Tabela 349, Agosto/2026, publicada em 09/11/2026**, e uma *nota revisional T336/T337 de setembro/2026*. Vale trocar a fonte para a página `relatorio-sintetico-de-composicoes-118`, que responde ao GitHub, antes ou junto do lote 1.

## Bases prontas para entrar (lote 1)

### SIURB e SIURB INFRA (Prefeitura de SP)
- **Página:** `https://prefeitura.sp.gov.br/web/obras/w/tabelas_de_custos/355179`. Uma visita serve às duas bases.
- **Hoje:** data-base **Julho/2026**, publicada em 16/09/2026, com rerratificação em 01/10/2026.
- **Como ler:**
  - A versão vem de `.psp-agencies-content__subtitle`, no texto "Data-Base: Julho de 2026".
  - A data de publicação e a de rerratificação vêm da frase "publicadas no dia … com rerratificação publicada no dia …".
  - Os arquivos separam as duas bases: os que têm `-edif-` são da SIURB e os que têm `-infra-` são da SIURB INFRA. Usar só links `/documents/d/obras/`.
- **Revisões:** o número no fim do nome do arquivo aumenta a cada revisão (`-1-` vira `-2-`). A assinatura da lista de arquivos já pega isso.
- **Cuidados:** normalizar `&nbsp;`. Ignorar os links antigos `/cidade/secretarias/upload/` que aparecem no meio da lista.
- **Esforço:** baixo. Um item por base (chave `edif` e `infra`) dentro de uma só fonte, como o SICRO faz com os estados.

### DERSP (TPU)
- **Página:** `http://200.144.30.103/tpu-internet/`. É o sistema para onde o botão "Baixar Arquivos" do site do DER-SP aponta. Só funciona por HTTP, num endereço IP fixo.
- **Hoje:** **TPU de 31/07/2026** (`TPU_07_2026.zip`). O arquivo foi alterado em 05/11/2026.
- **Como ler:** a primeira `option` de `select#cboTPU`, no formato `TPU_MM_AAAA.zip` com a data ao lado. Não exige JS.
- **Revisões:** o nome não muda numa republicação. Opcional: uma requisição HEAD no zip para guardar `Last-Modified` e tamanho na assinatura.
- **Cuidados:** a página é ISO-8859-1, o que o coletor já trata. Se o IP mudar, a leitura falha e aparece como falha (nunca como "sem novidade"). Nesse caso, achar o link novo no site do DER-SP.
- **Esforço:** baixo.

### COMPESA
- **Página:** `https://servicos.compesa.com.br/engenharia/`
- **Hoje:** data-base **10/2026**, com arquivo de 02/12/2026.
- **Como ler:** links `/wp-content/uploads/AAAA/MM/T.C.(-)AAAA.DB-MM.AAAA_…`. A versão sai do `DB-MM.AAAA`. A pasta de upload (`/AAAA/MM/`) dá o mês da publicação.
- **Revisões:** sufixo `-revNN` nos arquivos.
- **Cuidados:** os nomes variam (`T.C.-2026` e `T.C.2026`, sufixos `-1-39`). A linha do tempo da página está desatualizada e deve ser ignorada.
- **Esforço:** baixo.

### AGESUL (MS)
- **Página:** `https://www.agesul.ms.gov.br/informativos/boletins/`
- **Hoje:** **Junho/2026**, com e sem desoneração, enviado em 09/2026. A versão anterior foi Janeiro/2026. As versões são semestrais.
- **Como ler:** blocos com `.boletim-info h2` (por exemplo "Boletim Junho 2026 com Desoneração") e link `a.btn-visualizar`. A versão é o maior (ano, mês) entre os títulos.
- **Revisões:** não há padrão de retificação; a assinatura da lista de links cobre isso.
- **Cuidados:** a página tem cerca de 780 KB. Não usar `/wp-json/`, que devolve uma página de manutenção.
- **Esforço:** baixo.

### SEDOP (hoje SEOP-PA)
- **Página:** `https://www.seop.pa.gov.br/planilha-de-custo-0`. O site antigo `sedop.pa.gov.br` redireciona para cá.
- **Hoje:** **Outubro/2026**. O PDF é de 02/10/2026.
- **Como ler:** dentro de `article`, os anos aparecem em negrito grande e os meses em itálico, seguidos dos links "Planilha de custo" e "CCU". A versão é o último par (ano, mês) da página.
- **Cuidados:**
  - Existe também `/planilha-de-custo`, sem o "-0", que é uma cópia velha parada em março/2026. Não usar.
  - O robots.txt pede **10 s entre requisições**. Com uma visita por dia, isso já é respeitado.
- **Esforço:** baixo a médio, porque a estrutura da página é só formatação.

## Respondem ao GitHub, mas precisam de decisão

### AGETOP Rodoviária (GOINFRA)
- **Página candidata:** `…/obras-rodoviarias/custos-referenciais/projetos-e-consultoria/projetos-e-consultoria-tabelas/obras-rodoviarias-custo-referencial-de-servicos/`
- **Hoje:** **Agosto/2026, tabela T345**, publicada em 04/11/2026.
- **Como ler:** o primeiro parágrafo traz "Custos de Referencial de Serviços – AGOSTO/2026 – Publicada em 04/11/2026". O número da tabela vem do link no CDN (`/Obras Rodoviarias/T345/`).
- **Decisão:** essa série fica em "Projetos e Consultoria". A tabela de *obras* rodoviárias (terraplenagem, pavimentação e obras de arte especiais) não tem página pública ativa: o botão no site está sem link. **Confirmar qual série o OrçaFascio chama de "AGETOP RODOVIARIA".** Se for a de obras, ela vai para a conferência manual.
- **Cuidados:** o site devolve erro 503 de vez em quando, e o coletor já tenta de novo uma vez.

### CPOS → CDHU?
- O site da CPOS (`www.cpos.sp.gov.br`) não respondeu nem daqui nem do GitHub.
- A CDHU publica uma "Tabela de Composição de Serviços" que responde ao GitHub. A última é **Agosto/2026**, e a publicação é trimestral.
- **Decisão:** confirmar se essa tabela da CDHU é a mesma base que o OrçaFascio chama de CPOS. Se for, o leitor é fácil: ler o texto do link, porque os nomes dos arquivos não têm padrão.

## Bloqueiam os servidores do GitHub

Funcionam pela conexão de pesquisa, mas não do GitHub. Pela regra do briefing, ficam para conferência manual.

| Base | Resultado no GitHub | O que daria para ler |
| --- | --- | --- |
| CPOS | sem resposta (a conexão não abre) | não deu para ver nem pela conexão de pesquisa |
| SCO-Rio | conexão recusada | `select[name=fgv_ref]` com a opção marcada: **10/2026** |
| EMOP | conexão derrubada | só um indício: "itens substituídos no boletim julho/2026" |
| SINAPI | 403 | Outubro/2026 |
| ORSE | sem resposta | Setembro/2026 |
| EMBASA | sem resposta | Junho/2026 |

Se o time decidir por um runner próprio num computador da empresa, num repositório privado, essas 6 bases entram juntas. Os leitores da SINAPI, ORSE e EMBASA já estão prontos; o do SCO é simples (1 visita).

## Só com login, assinatura ou sem fonte online

- **FDE:** os catálogos ficam numa plataforma com cadastro (`produtostecnicos.fde.sp.gov.br`).
- **SBC:** base privada e paga (Informativo SBC). Há uma parceria anunciada com o OrçaFascio, então talvez o fornecedor consiga avisar as versões pelo canal da parceria.
- **SETOP (SICOR-MG):** consulta só com login gov.br no portal do DER-MG. A antiga página da SETOP proíbe robôs (`Disallow: /`).
- **EMOP (boletim):** vendido com login.
- **CAEMA:** o site não publica tabela de preços, e o robots.txt proíbe ler o conteúdo dinâmico (`/api/`). O OrçaFascio está em 12/2019, o que sugere uma base descontinuada.

Não automatizar o que exige login: o briefing deixa fontes com login fora.

## Ordem sugerida

1. **Corrigir a AGETOP Civil** para ler a página pública (Tabela 349, Agosto/2026). Isso corrige uma leitura que hoje está defasada.
2. **Lote 1:** SIURB, SIURB INFRA, DERSP, COMPESA, AGESUL e SEDOP. São 5 visitas por dia, porque SIURB e SIURB INFRA dividem a página. O Lovable precisa cadastrar `siurb`, `dersp`, `compesa`, `agesul` e `sedop` em `bases_fontes`.
3. **Depois das decisões:** AGETOP Rodoviária e CDHU no lugar da CPOS.
4. **Bloqueadas pelo GitHub:** decidir sobre o runner próprio.

Com o lote 1 e a correção da AGETOP Civil, o coletor passa de 7 para 12 fontes funcionando no GitHub, cobrindo 13 das 24 bases do OrçaFascio.
