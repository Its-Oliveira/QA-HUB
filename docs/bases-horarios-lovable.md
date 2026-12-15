# Prompt para o Lovable: vários horários na checagem das bases

Copie tudo abaixo da linha e mande para o Lovable.

---

O modal **Agendamento** da aba Bases de Preços passou a aceitar **até 4 horários por dia**, em vez de um só. O código já está no repositório. **Não reescreva** estes arquivos:

- `supabase/functions/bases-agenda/index.ts`
- `supabase/functions/bases-automacao/index.ts`
- `src/components/bases/AutomacaoBases.tsx` e `src/lib/basesAutomacao.ts`
- `scripts/bases/agenda.mjs` e o workflow

## 1. Migration

Rode exatamente este SQL. A coluna `hora` continua existindo e passa a guardar o primeiro horário, para compatibilidade.

```sql
alter table public.bases_agenda add column if not exists horas smallint[];
update public.bases_agenda set horas = array[hora] where horas is null;
alter table public.bases_agenda drop constraint if exists bases_agenda_horas_check;
alter table public.bases_agenda add constraint bases_agenda_horas_check
  check (horas is null or (cardinality(horas) between 1 and 4 and 0 <= all(horas) and 23 >= all(horas)));
```

## 2. Edge Functions

Publique de novo **`bases-agenda`** e **`bases-automacao`** como estão no repositório. Não crie secret novo.

Não altere nenhuma outra tabela, função nem o workflow.

## Para conferir

1. No modal Agendamento aparece "Adicionar horário". Salve dois horários, por exemplo 08:00 e 14:00.
2. `select hora, horas from bases_agenda` mostra `8` e `{8,14}`.
