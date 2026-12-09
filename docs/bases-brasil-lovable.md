# Prompt para o Lovable: bases lidas de São Paulo (SINAPI, SEDOP, ORSE, EMBASA)

Copie tudo abaixo da linha e mande para o Lovable.

---

## Contexto

Quatro sites de bases de preços só respondem a acessos do Brasil: SINAPI (CAIXA), SEDOP, ORSE e EMBASA. Das máquinas do GitHub (EUA) eles dão timeout ou 403. Uma Edge Function nova, **`bases-coletor-br`**, lê os quatro rodando na região de São Paulo. O workflow a chama com o cabeçalho `x-region: sa-east-1`, e ela se recusa a rodar em outra região. A sondagem de 09/12/2026 confirmou que os quatro respondem de `sa-east-1`.

O código já está no repositório. **Não reescreva nem altere** estes arquivos:

- `supabase/functions/bases-coletor-br/index.ts`
- `supabase/functions/_shared/basesBrasil.ts` e `supabase/functions/_shared/basesLogin.ts`
- a entrada `[functions.bases-coletor-br]` em `supabase/config.toml` (`verify_jwt = false`)
- o front, `scripts/bases/*` e `.github/workflows/*`

## 1. Migration

Rode exatamente este SQL:

```sql
insert into public.bases_fontes (id, nome, url, ativa) values
  ('sinapi', 'SINAPI (CAIXA)', 'https://www.caixa.gov.br/site/Paginas/downloads.aspx', true)
on conflict (id) do nothing;
```

## 2. Edge Functions

1. Publique **`bases-coletor-br`** como está no repositório. Ela usa `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `BASES_WEBHOOK_SECRET`, que já existem. Não crie secret novo. A dependência `npm:linkedom@0.18.12` é importada direto no arquivo.
2. Publique de novo **`bases-coletor-login`** e **`bases-credenciais`**, sem mudar nada: o `_shared/basesLogin.ts` que elas usam mudou.
3. **Apague** a função de teste **`bases-sondagem-br`**. Ela já saiu do repositório e não é mais usada.

## Não faça

- Não altere `bases-checagem-webhook`, as tabelas `bases_*` (além do insert acima), o front, os scripts nem o workflow.
- Não registre conteúdo das páginas nem corpo de requisição em log.

## Para conferir

1. Um `POST` em `bases-coletor-br` sem `X-Webhook-Secret` responde **401**.
2. `select id from bases_fontes where id = 'sinapi'` retorna uma linha.
3. Chamar `bases-sondagem-br` responde **404**.
