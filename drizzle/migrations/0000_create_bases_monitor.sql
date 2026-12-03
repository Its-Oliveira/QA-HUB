CREATE TABLE public.bases_fontes (
  id text PRIMARY KEY,
  nome text NOT NULL,
  url text NOT NULL,
  ativa boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.bases_checagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fonte_id text NOT NULL REFERENCES public.bases_fontes(id),
  execucao_id text NOT NULL,
  checado_em timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('mudou','sem_mudanca','falhou')),
  motivo text,
  tipo_falha text CHECK (tipo_falha IN ('acesso_negado','leitura','rede')),
  conferencia_manual boolean NOT NULL DEFAULT false,
  pagina_atualizada_em text,
  observacao text,
  duracao_ms integer,
  itens jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fonte_id, execucao_id)
);
CREATE INDEX bases_checagens_fonte_checado_idx ON public.bases_checagens (fonte_id, checado_em DESC);
CREATE TABLE public.bases_itens (
  fonte_id text NOT NULL REFERENCES public.bases_fontes(id),
  chave text NOT NULL DEFAULT '',
  referencia text,
  rotulo text,
  publicado_em text,
  assinatura text,
  detectado_em timestamptz,
  ultima_leitura_ok_em timestamptz,
  versao_orcafascio text,
  versao_orcafascio_atualizada_em timestamptz,
  versao_orcafascio_atualizada_por uuid,
  PRIMARY KEY (fonte_id, chave)
);
CREATE TABLE public.bases_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fonte_id text NOT NULL REFERENCES public.bases_fontes(id),
  chave text NOT NULL DEFAULT '',
  referencia text NOT NULL,
  rotulo text,
  publicado_em text,
  assinatura text NOT NULL,
  detectado_em timestamptz NOT NULL,
  checagem_id uuid REFERENCES public.bases_checagens(id),
  UNIQUE (fonte_id, chave, referencia, assinatura)
);
CREATE INDEX bases_versoes_checagem_idx ON public.bases_versoes (checagem_id);

GRANT SELECT ON public.bases_fontes, public.bases_checagens, public.bases_itens, public.bases_versoes TO authenticated;
GRANT UPDATE (versao_orcafascio, versao_orcafascio_atualizada_em, versao_orcafascio_atualizada_por) ON public.bases_itens TO authenticated;
GRANT ALL ON public.bases_fontes, public.bases_checagens, public.bases_itens, public.bases_versoes TO service_role;
REVOKE ALL ON public.bases_fontes, public.bases_checagens, public.bases_itens, public.bases_versoes FROM anon;

ALTER TABLE public.bases_fontes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bases_checagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bases_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bases_versoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ler fontes" ON public.bases_fontes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ler checagens" ON public.bases_checagens FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ler itens" ON public.bases_itens FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ler versoes" ON public.bases_versoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Atualizar versao OrcaFascio" ON public.bases_itens FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

INSERT INTO public.bases_fontes (id, nome, url) VALUES
('sicro-sudeste','SICRO (Sudeste)','https://www.gov.br/dnit/pt-br/assuntos/planejamento-e-pesquisa/custos-referenciais/sistemas-de-custos/sicro/relatorios/relatorios-sicro/sudeste/sudeste'),
('sudecap','SUDECAP','https://prefeitura.pbh.gov.br/sudecap/tabela-de-precos'),
('iopes','IOPES (DER-ES)','https://der.es.gov.br/referencial-de-precos-edificacoes'),
('goinfra-civil','AGETOP Civil (GOINFRA)','https://goias.gov.br/goinfra/relatorio-sintetico-de-composicoes/'),
('derpr','DERPR','https://www.der.pr.gov.br/Pagina/Normas-e-Custos-Rodoviarios'),
('caern','CAERN','https://www.caern.com.br/servicos/tabela-de-precos/');