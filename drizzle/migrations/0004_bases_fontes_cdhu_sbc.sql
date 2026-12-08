insert into public.bases_fontes (id, nome, url, ativa) values
  ('cdhu', 'CPOS/CDHU (Boletim)', 'https://app.cdhu.sp.gov.br/boletim/download.php', true),
  ('sbc', 'SBC (Informativo SBC)', 'https://informativosbc.com.br/mgw?wlapp=SBC', true)
on conflict (id) do nothing;