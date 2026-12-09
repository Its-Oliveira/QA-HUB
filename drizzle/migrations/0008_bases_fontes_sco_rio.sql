insert into public.bases_fontes (id, nome, url, ativa) values
  ('sco-rio', 'SCO-Rio', 'https://www2.rio.rj.gov.br/sco/PesqServSCO.cfm', true)
on conflict (id) do nothing;