CREATE TABLE public.bases_agenda (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  hora smallint NOT NULL DEFAULT 8 CHECK (hora BETWEEN 0 AND 23),
  ativa boolean NOT NULL DEFAULT true,
  atualizado_em timestamptz DEFAULT now(),
  atualizado_por uuid
);
GRANT ALL ON public.bases_agenda TO service_role;
ALTER TABLE public.bases_agenda ENABLE ROW LEVEL SECURITY;
INSERT INTO public.bases_agenda (id, hora, ativa) VALUES (1, 8, true) ON CONFLICT DO NOTHING;