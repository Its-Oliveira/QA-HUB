alter table public.bases_agenda add column if not exists horas smallint[];

update public.bases_agenda set horas = array[hora] where horas is null;

alter table public.bases_agenda drop constraint if exists bases_agenda_horas_check;

alter table public.bases_agenda add constraint bases_agenda_horas_check

  check (horas is null or (cardinality(horas) between 1 and 4 and 0 <= all(horas) and 23 >= all(horas)));