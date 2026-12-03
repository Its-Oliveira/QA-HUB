# Prompt para o Lovable: cadastrar as fontes ORSE, EMBASA e SEINFRA-CE

Copie tudo abaixo da linha e mande para o Lovable.

---

O monitor de bases de preços ganhou três fontes novas: **ORSE** (Sergipe), **EMBASA** (Bahia) e **SEINFRA-CE** (Ceará). O coletor no GitHub Actions já lê essas fontes e envia o resultado para a Edge Function `bases-checagem-webhook`. A função ignora fontes que não estão em `bases_fontes`, por isso falta só cadastrar as fontes.

Crie uma migration que insere estas linhas em `bases_fontes`, com `on conflict (id) do nothing`:

| `id` | `nome` | `url` | `ativa` |
| --- | --- | --- | --- |
| `orse` | `ORSE` | `https://orse.cehop.se.gov.br/` | `true` |
| `embasa` | `EMBASA` | `https://www.embasa.ba.gov.br/` | `true` |
| `seinfra` | `SEINFRA-CE` | `https://www.ce.gov.br/seinfra/tabela-de-custos/` | `true` |

Se já existir uma linha com `id = 'sinapi'`, marque `ativa = false` nela: essa fonte ficou de fora porque o site da CAIXA bloqueia o GitHub.

Não altere nenhuma outra tabela, função, policy nem arquivo do front.
