# Prompt para o Lovable: cadastrar a fonte SINAPI

Copie tudo abaixo da linha e mande para o Lovable.

---

O monitor de bases de preços ganhou uma fonte nova, a **SINAPI** (CAIXA). O coletor no GitHub Actions já lê essa fonte e envia o resultado para a Edge Function `bases-checagem-webhook`. A função ignora fontes que não estão em `bases_fontes`, por isso falta só cadastrar a fonte.

Crie uma migration que insere esta linha em `bases_fontes`:

| coluna | valor |
| --- | --- |
| `id` | `sinapi` |
| `nome` | `SINAPI` |
| `url` | `https://www.caixa.gov.br/site/Paginas/downloads.aspx#categoria_888` |
| `ativa` | `true` |

Use `on conflict (id) do nothing`, para a migration poder rodar de novo sem erro.

Não altere nenhuma outra tabela, função, policy nem arquivo do front.
