# Prompt para o Lovable: SCO-Rio no monitor de bases

Copie tudo abaixo da linha e mande para o Lovable.

---

A Edge Function `bases-coletor-br` ganhou mais uma fonte: o **SCO-Rio**, da Prefeitura do Rio. Esse site também recusa conexões de fora do Brasil, então é lido de São Paulo, junto com SINAPI, SEDOP, ORSE e EMBASA. O código já está no repositório. **Não reescreva** `supabase/functions/bases-coletor-br/index.ts` nem `supabase/functions/_shared/basesBrasil.ts`.

## 1. Migration

Rode exatamente este SQL:

```sql
insert into public.bases_fontes (id, nome, url, ativa) values
  ('sco-rio', 'SCO-Rio', 'https://www2.rio.rj.gov.br/sco/PesqServSCO.cfm', true)
on conflict (id) do nothing;
```

## 2. Edge Function

Publique de novo **`bases-coletor-br`** como está no repositório. Não crie secret novo.

Não altere nenhuma outra função, tabela, o front, os scripts nem o workflow.

## Para conferir

`select id from bases_fontes where id = 'sco-rio'` retorna uma linha.
