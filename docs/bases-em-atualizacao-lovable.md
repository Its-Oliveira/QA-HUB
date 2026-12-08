# Prompt para o Lovable: marcar base como "sendo atualizada"

Copie tudo abaixo da linha e mande para o Lovable.

---

Na aba **Bases de Preços**, uma base com versão nova pode ser marcada como **"Sendo atualizada"**, para o time saber quem já começou a importar a versão no OrçaFascio. O front já está pronto no repositório: `src/pages/Bases.tsx`, `src/lib/bases.ts` e os tipos de `bases_itens` em `src/integrations/supabase/types.ts`. **Não reescreva** esses arquivos. Falta só a migration.

## Migration

Rode exatamente este SQL:

```sql
alter table public.bases_itens
  add column if not exists em_atualizacao_desde timestamptz,
  add column if not exists em_atualizacao_por uuid,
  add column if not exists em_atualizacao_referencia text;

grant update (em_atualizacao_desde, em_atualizacao_por, em_atualizacao_referencia)
  on public.bases_itens to authenticated;
```

A policy de update de `bases_itens` para `authenticated` já existe. Não crie outra.

## Não faça

- Não altere `bases-checagem-webhook`, as Edge Functions, o coletor nem o workflow. O webhook faz upsert só das colunas dele, então a marcação não é apagada pela checagem diária.
- Não mude as outras colunas nem as permissões de `bases_itens`.

## Para conferir

1. Uma base com "Nova versão" mostra o botão **Marcar como sendo atualizada** na coluna Situação.
2. Ao clicar, aparece o selo "Sendo atualizada", com a data e um X para remover.
3. O filtro **Sendo atualizadas** mostra só essas bases.
4. Ao clicar em "Marcar … como importada", a base fica "Em dia" e o selo some.
