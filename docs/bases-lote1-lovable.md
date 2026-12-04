# Prompt para o Lovable: cadastrar as fontes do lote 1

Copie tudo abaixo da linha e mande para o Lovable. Se o prompt anterior (`docs/bases-novas-fontes-lovable.md`: ORSE, EMBASA e SEINFRA-CE) ainda não foi enviado, mande aquele primeiro.

---

O monitor de bases de preços ganhou seis fontes novas. O coletor no GitHub Actions já lê essas fontes e envia o resultado para a Edge Function `bases-checagem-webhook`. Essa função ignora fontes que não estão em `bases_fontes`, então falta só cadastrá-las.

Crie uma migration que insere estas linhas em `bases_fontes`, com `on conflict (id) do nothing`:

| `id` | `nome` | `url` | `ativa` |
| --- | --- | --- | --- |
| `goinfra-rodoviaria` | `AGETOP Rodoviária (GOINFRA)` | `https://goias.gov.br/goinfra/obras-rodoviarias/custos-referenciais/projetos-e-consultoria/projetos-e-consultoria-tabelas/obras-rodoviarias-custo-referencial-de-servicos/` | `true` |
| `siurb` | `SIURB (Prefeitura de SP)` | `https://prefeitura.sp.gov.br/web/obras/w/tabelas_de_custos/355179` | `true` |
| `dersp` | `DERSP (TPU)` | `http://200.144.30.103/tpu-internet/` | `true` |
| `compesa` | `COMPESA` | `https://servicos.compesa.com.br/engenharia/` | `true` |
| `agesul` | `AGESUL` | `https://www.agesul.ms.gov.br/informativos/boletins/` | `true` |
| `sedop` | `SEDOP (SEOP-PA)` | `https://www.seop.pa.gov.br/planilha-de-custo-0` | `true` |

Na mesma migration, atualize o endereço da fonte que já existe:

```sql
update bases_fontes
set url = 'https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes-118/'
where id = 'goinfra-civil';
```

A fonte `siurb` manda dois itens por checagem, com `chave` `edif` (SIURB) e `infra` (SIURB INFRA). É o mesmo formato que o SICRO já usa com a sigla do estado. Não precisa mudar nada no webhook.

Não altere nenhuma outra tabela, função, policy nem arquivo do front.
