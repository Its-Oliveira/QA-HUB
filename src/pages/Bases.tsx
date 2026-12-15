import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleDashed,
  Hammer,
  Clock,
  Database,
  ExternalLink,
  HelpCircle,
  MapPin,
  Pencil,
  PowerOff,
  Radar,
  RefreshCw,
  Sparkles,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  checagemAtrasada,
  emAtualizacao,
  formatarDataPublicacao,
  formatarReferencia,
  formatarRotulo,
  montarLinhas,
  ultimaExecucao,
  type Checagem,
  type FormatoMes,
  type Situacao,
} from "@/lib/bases";
import { REGIOES, montarCatalogo, type LinhaCatalogo, type Regiao } from "@/lib/basesCatalogo";
import { AcoesAutomacao, useEstadoAutomacao } from "@/components/bases/AutomacaoBases";
import { formatarHoras, horasDaAgenda } from "@/lib/basesAutomacao";

const WORKFLOW_URL = "https://github.com/Its-Oliveira/QA-HUB/actions/workflows/bases-coletor.yml";

type Tom = "warning" | "success" | "destructive" | "primary" | "muted";

const tons: Record<Tom, { chip: string; icone: string }> = {
  warning: { chip: "bg-warning/15 text-warning ring-warning/30", icone: "bg-warning/15 text-warning" },
  success: { chip: "bg-success/15 text-success ring-success/30", icone: "bg-success/15 text-success" },
  destructive: { chip: "bg-destructive/15 text-destructive ring-destructive/30", icone: "bg-destructive/15 text-destructive" },
  primary: { chip: "bg-primary/15 text-primary ring-primary/30", icone: "bg-primary/15 text-primary" },
  muted: { chip: "bg-muted text-muted-foreground ring-border", icone: "bg-muted text-muted-foreground" },
};

const situacaoInfo: Record<Situacao | "sem_automacao", { label: string; tom: Tom; icone: LucideIcon }> = {
  nova_versao: { label: "Nova versão", tom: "warning", icone: Sparkles },
  republicada: { label: "Republicada", tom: "warning", icone: RefreshCw },
  nao_informada: { label: "Informe a versão", tom: "muted", icone: CircleDashed },
  em_dia: { label: "Em dia", tom: "success", icone: CheckCircle2 },
  sem_leitura: { label: "Sem leitura", tom: "muted", icone: HelpCircle },
  sem_automacao: { label: "Sem automação", tom: "muted", icone: PowerOff },
};

const statusChecagem: Record<Checagem["status"], { label: string; tom: Tom; icone: LucideIcon }> = {
  mudou: { label: "Mudou", tom: "primary", icone: Sparkles },
  sem_mudanca: { label: "Sem mudança", tom: "success", icone: CheckCircle2 },
  falhou: { label: "Falhou", tom: "destructive", icone: XCircle },
};

type Filtro = "todas" | "monitoradas" | "pendencias" | "atualizando" | "falhas";

// Preferência de quem está vendo (só neste navegador): como mostrar a versão no OrçaFascio.
const CHAVE_FORMATO = "bases:formato-versao";
const lerFormato = (): FormatoMes => {
  try {
    return localStorage.getItem(CHAVE_FORMATO) === "nome" ? "nome" : "numero";
  } catch {
    return "numero";
  }
};
const PENDENTES: LinhaCatalogo["situacao"][] = ["nova_versao", "republicada", "nao_informada"];

const relativo = (iso: string | null | undefined) =>
  iso ? formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR }) : "nunca";

const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const Chip = ({ tom, icone: Icone, children }: { tom: Tom; icone?: LucideIcon; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tons[tom].chip}`}>
    {Icone && <Icone className="h-3.5 w-3.5" />}
    {children}
  </span>
);

const Resumo = ({
  icone: Icone,
  tom,
  rotulo,
  valor,
  detalhe,
  onClick,
  ativo,
}: {
  icone: LucideIcon;
  tom: Tom;
  rotulo: string;
  valor: ReactNode;
  detalhe?: string;
  /** Card clicável: aplica o filtro correspondente na tabela. */
  onClick?: () => void;
  ativo?: boolean;
}) => {
  const conteudo = (
    <>
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${tons[tom].icone}`}>
        <Icone className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{rotulo}</p>
        <p className="truncate text-xl font-semibold text-foreground">{valor}</p>
        {detalhe && <p className="truncate text-xs text-muted-foreground" title={detalhe}>{detalhe}</p>}
      </div>
    </>
  );
  const classe = "flex items-center gap-4 rounded-xl border bg-card p-4 text-left";
  if (!onClick) return <div className={`${classe} border-border`}>{conteudo}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`${classe} transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        ativo ? "border-primary/60 ring-1 ring-primary/40" : "border-border"
      }`}
    >
      {conteudo}
    </button>
  );
};

const Bases = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [regiao, setRegiao] = useState<"todas" | Regiao>("todas");
  const [formato, setFormatoState] = useState<FormatoMes>(lerFormato);
  const setFormato = (f: FormatoMes) => {
    setFormatoState(f);
    try {
      localStorage.setItem(CHAVE_FORMATO, f);
    } catch {
      /* sem armazenamento: vale só nesta visita */
    }
  };

  const { data: fontes = [], isLoading: carregandoFontes } = useQuery({
    queryKey: ["bases_fontes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("bases_fontes").select("id, nome, url, ativa").order("nome");
      if (error) throw error;
      return data;
    },
  });
  const { data: itens = [] } = useQuery({
    queryKey: ["bases_itens"],
    queryFn: async () => {
      const { data, error } = await supabase.from("bases_itens").select("*");
      if (error) throw error;
      return data;
    },
  });
  const { data: checagens = [] } = useQuery({
    queryKey: ["bases_checagens"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bases_checagens")
        .select("fonte_id, checado_em, status, motivo, tipo_falha, conferencia_manual")
        .order("checado_em", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as Checagem[];
    },
  });

  const linhas = montarLinhas(fontes, itens, checagens);
  const catalogo = montarCatalogo(linhas);
  const ultima = ultimaExecucao(checagens);
  const { data: automacao } = useEstadoAutomacao();
  const agendaPausada = automacao?.agenda.ativa === false;
  const atrasada = !carregandoFontes && !agendaPausada && checagemAtrasada(ultima);

  const monitoradas = catalogo.filter((c) => c.linha);
  const falhou = (c: LinhaCatalogo) => c.linha?.ultimaChecagem?.status === "falhou";
  const novas = catalogo.filter((c) => c.situacao === "nova_versao" || c.situacao === "republicada").length;
  const emDia = catalogo.filter((c) => c.situacao === "em_dia").length;
  const comFalha = catalogo.filter(falhou).length;
  const atualizando = (c: LinhaCatalogo) => !!emAtualizacao(c.linha?.item ?? null, c.situacao);
  const emAndamento = catalogo.filter(atualizando);
  const qtdAtualizando = emAndamento.length;
  const semAutomacao = catalogo.length - monitoradas.length;

  const naRegiao = catalogo.filter((c) => regiao === "todas" || c.base.regiao === regiao);
  const passaFiltro = (c: LinhaCatalogo) =>
    filtro === "pendencias"
      ? PENDENTES.includes(c.situacao)
      : filtro === "atualizando"
        ? atualizando(c)
        : filtro === "falhas"
        ? falhou(c)
        : filtro === "monitoradas"
          ? !!c.linha
          : true;
  const visiveis = naRegiao.filter(passaFiltro);
  const grupos = REGIOES.map((r) => ({ regiao: r, bases: visiveis.filter((c) => c.base.regiao === r) })).filter((g) => g.bases.length);

  const chaveBase = (c: LinhaCatalogo) => `${c.base.regiao}:${c.base.nome}`;

  const salvarVersao = async (c: LinhaCatalogo, versao: string | null) => {
    const l = c.linha!;
    setSalvando(true);
    const { error } = await supabase
      .from("bases_itens")
      .update({
        versao_orcafascio: versao,
        versao_orcafascio_atualizada_em: new Date().toISOString(),
        versao_orcafascio_atualizada_por: user?.id ?? null,
        // a versão foi informada/importada: a marca "sendo atualizada" perde o sentido
        // (só manda as colunas se a marca existir, para não depender delas)
        ...(l.item?.em_atualizacao_desde
          ? { em_atualizacao_desde: null, em_atualizacao_por: null, em_atualizacao_referencia: null }
          : {}),
      })
      .eq("fonte_id", l.fonte.id)
      .eq("chave", l.chave);
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível salvar a versão");
      return;
    }
    setEditando(null);
    queryClient.invalidateQueries({ queryKey: ["bases_itens"] });
    toast.success(`${c.base.nome}: versão no OrçaFascio atualizada`);
  };

  const marcarAtualizacao = async (c: LinhaCatalogo, iniciar: boolean) => {
    const l = c.linha!;
    setSalvando(true);
    const { error } = await supabase
      .from("bases_itens")
      .update(
        iniciar
          ? { em_atualizacao_desde: new Date().toISOString(), em_atualizacao_por: user?.id ?? null, em_atualizacao_referencia: l.item?.referencia ?? null }
          : { em_atualizacao_desde: null, em_atualizacao_por: null, em_atualizacao_referencia: null },
      )
      .eq("fonte_id", l.fonte.id)
      .eq("chave", l.chave);
    setSalvando(false);
    if (error) {
      toast.error("Não foi possível salvar a marcação");
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["bases_itens"] });
    toast.success(iniciar ? `${c.base.nome}: marcada como sendo atualizada` : `${c.base.nome}: marcação removida`);
  };

  // ---- Pedaços reaproveitados na tabela (desktop) e nos cards (celular) ----

  const nomeBase = (c: LinhaCatalogo) => (
    <div className="flex items-start gap-3">
      <div
        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          c.linha ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"
        }`}
      >
        <Database className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        {c.linha ? (
          <a
            href={c.linha.fonte.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary"
          >
            {c.base.nome}
            <ExternalLink className="h-3.5 w-3.5 opacity-50 group-hover:opacity-100" />
          </a>
        ) : (
          <p className="font-semibold text-foreground">{c.base.nome}</p>
        )}
        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="h-3 w-3" /> {c.base.local}
        </p>
      </div>
    </div>
  );

  const versaoPublicada = (c: LinhaCatalogo) => {
    const item = c.linha?.item;
    if (!c.linha) return <span className="text-xs text-muted-foreground">Automação ainda não criada</span>;
    if (!item?.referencia) return <span className="text-sm text-muted-foreground">Ainda não lida</span>;
    return (
      <div>
        <p className="font-medium text-foreground">{formatarRotulo(item.rotulo, item.referencia, formato)}</p>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {item.publicado_em && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3 w-3" /> publicada {formatarDataPublicacao(item.publicado_em)}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Radar className="h-3 w-3" /> detectada {relativo(item.detectado_em)}
          </span>
        </div>
      </div>
    );
  };

  const versaoOrcafascio = (c: LinhaCatalogo) => {
    const k = chaveBase(c);
    const item = c.linha?.item;
    if (editando === k) {
      return (
        <div className="flex items-center gap-1">
          <input
            type="month"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-label="Mês de referência no OrçaFascio"
            className="rounded-md border border-border bg-secondary px-2 py-1 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 lg:text-xs"
          />
          <button
            disabled={salvando || !/^\d{4}-\d{2}$/.test(valor)}
            onClick={() => salvarVersao(c, valor)}
            aria-label="Salvar"
            className="rounded-md p-1.5 text-success hover:bg-success/10 disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
          </button>
          <button onClick={() => setEditando(null)} aria-label="Cancelar" className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary">
            <X className="h-4 w-4" />
          </button>
        </div>
      );
    }
    const podeMarcar = item?.referencia && c.situacao !== "em_dia";
    return (
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-center gap-1">
          {c.versaoOrcafascio ? (
            <span
              title={c.versaoDoCatalogo ? "Versão da lista do OrçaFascio de 03/12/2026" : undefined}
              className="rounded-md bg-secondary px-2 py-1 font-mono text-sm font-medium text-foreground ring-1 ring-inset ring-border"
            >
              {formatarReferencia(c.versaoOrcafascio, formato)}
            </span>
          ) : (
            <span className="rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground">Não informada</span>
          )}
          {item && (
            <button
              onClick={() => {
                setEditando(k);
                setValor(c.versaoOrcafascio && /^\d{4}-\d{2}$/.test(c.versaoOrcafascio) ? c.versaoOrcafascio : item.referencia ?? "");
              }}
              aria-label="Editar versão no OrçaFascio"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {podeMarcar && (
          <button
            disabled={salvando}
            onClick={() => salvarVersao(c, item!.referencia)}
            className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-40"
          >
            <Check className="h-3 w-3" /> Marcar {c.base.versaoPorTabela ? item!.rotulo : formatarReferencia(item!.referencia, formato)} como importada
          </button>
        )}
      </div>
    );
  };

  const situacao = (c: LinhaCatalogo) => {
    const s = situacaoInfo[c.situacao];
    const chip = <Chip tom={s.tom} icone={s.icone}>{s.label}</Chip>;
    const item = c.linha?.item ?? null;
    if (c.situacao !== "nova_versao" && c.situacao !== "republicada") return chip;
    const marca = emAtualizacao(item, c.situacao);
    if (!marca) {
      return (
        <div className="flex flex-col items-start gap-2">
          {chip}
          <button
            disabled={salvando}
            onClick={() => marcarAtualizacao(c, true)}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
          >
            <Hammer className="h-3 w-3" /> Marcar como sendo atualizada
          </button>
        </div>
      );
    }
    const versao = marca.referencia && marca.referencia !== item?.referencia ? ` (${formatarReferencia(marca.referencia, formato)})` : "";
    return (
      <div className="flex flex-col items-start gap-1.5">
        <Chip tom="primary" icone={Hammer}>Sendo atualizada{versao}</Chip>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          desde {formatarDataHora(marca.desde)}
          <button
            disabled={salvando}
            onClick={() => marcarAtualizacao(c, false)}
            aria-label="Remover marcação de sendo atualizada"
            title="Remover marcação"
            className="rounded p-0.5 hover:bg-secondary hover:text-foreground disabled:opacity-40"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      </div>
    );
  };

  const checagem = (c: LinhaCatalogo) => {
    if (!c.linha) return <span className="text-xs text-muted-foreground">—</span>;
    const chk = c.linha.ultimaChecagem;
    if (!chk) return <span className="text-xs text-muted-foreground">Nunca checada</span>;
    const s = statusChecagem[chk.status];
    return (
      <div className="flex flex-col items-start gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tom={s.tom} icone={s.icone}>{s.label}</Chip>
          <span className="text-xs text-muted-foreground">{relativo(chk.checado_em)}</span>
        </div>
        {chk.status === "falhou" && (
          <div className="max-w-[16rem] rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
            {chk.motivo}
            {chk.conferencia_manual && <span className="block font-medium">Conferir direto no site</span>}
          </div>
        )}
        {c.linha.semLeituraBoaHaDias !== null && (
          <span className="text-xs text-warning">Sem leitura boa há {c.linha.semLeituraBoaHaDias} dias</span>
        )}
      </div>
    );
  };

  const filtros: { id: Filtro; label: string; qtd: number }[] = [
    { id: "todas", label: "Todas", qtd: naRegiao.length },
    { id: "monitoradas", label: "Monitoradas", qtd: naRegiao.filter((c) => c.linha).length },
    { id: "pendencias", label: "Pendências", qtd: naRegiao.filter((c) => PENDENTES.includes(c.situacao)).length },
    { id: "atualizando", label: "Sendo atualizadas", qtd: naRegiao.filter(atualizando).length },
    { id: "falhas", label: "Falhas", qtd: naRegiao.filter(falhou).length },
  ];

  const abaRegiao = (id: "todas" | Regiao, label: string) => (
    <button
      key={id}
      onClick={() => setRegiao(id)}
      className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
        regiao === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Bases de Preços</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {!automacao
              ? "Checagem automática diária."
              : agendaPausada
                ? "Checagem automática pausada: rode pelo botão."
                : `Checagem automática diária às ${formatarHoras(horasDaAgenda(automacao.agenda))}.`}{" "}
            A automação só detecta; conferir e importar a base continuam manuais.
          </p>
        </div>
        <AcoesAutomacao />
      </div>

      {atrasada && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="text-sm">
            <p className="font-medium text-foreground">
              A checagem diária está atrasada{ultima ? `: a última foi ${relativo(ultima)}` : ": nenhuma checagem registrada"}.
            </p>
            <p className="mt-1 text-muted-foreground">
              Enquanto isso, novas versões não são detectadas. O GitHub desliga agendamentos de repositórios públicos após 60 dias
              sem atividade.{" "}
              <a href={WORKFLOW_URL} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                Abrir o workflow e reativar o agendamento
              </a>
            </p>
          </div>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <Resumo
          icone={Clock}
          tom={atrasada ? "destructive" : "primary"}
          rotulo="Última checagem"
          valor={relativo(ultima)}
          detalhe={automacao ? (agendaPausada ? "agendamento pausado" : `roda todo dia às ${formatarHoras(horasDaAgenda(automacao.agenda))}`) : undefined}
        />
        <Resumo icone={Sparkles} tom={novas ? "warning" : "muted"} rotulo="Versões novas" valor={novas} detalhe="publicadas e não importadas" />
        <Resumo
          icone={Hammer}
          tom={qtdAtualizando ? "primary" : "muted"}
          rotulo="Sendo atualizadas"
          valor={novas ? `${qtdAtualizando} de ${novas}` : qtdAtualizando}
          detalhe={qtdAtualizando ? emAndamento.map((c) => c.base.nome).join(", ") : novas ? "nenhuma versão nova em andamento" : "nada para atualizar"}
          onClick={() => setFiltro(filtro === "atualizando" ? "todas" : "atualizando")}
          ativo={filtro === "atualizando"}
        />
        <Resumo icone={XCircle} tom={comFalha ? "destructive" : "muted"} rotulo="Bases com falha" valor={comFalha} detalhe="na última leitura" />
        <Resumo
          icone={CheckCircle2}
          tom={emDia ? "success" : "muted"}
          rotulo="Em dia"
          valor={`${emDia} de ${monitoradas.length}`}
          detalhe={`monitoradas · ${semAutomacao} de ${catalogo.length} sem automação`}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="flex overflow-x-auto border-b border-border px-2">
          {abaRegiao("todas", "Todas as bases")}
          {REGIOES.map((r) => abaRegiao(r, r))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3">
          <div className="inline-flex rounded-lg border border-border bg-background p-1">
            {filtros.map((f) => (
              <button
                key={f.id}
                onClick={() => setFiltro(f.id)}
                className={`flex min-h-8 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors ${
                  filtro === f.id ? "bg-secondary text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
                <span className={`rounded-full px-1.5 text-[10px] ${filtro === f.id ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>
                  {f.qtd}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Formato do mês:</span>
            <div className="inline-flex rounded-lg border border-border bg-background p-1" role="radiogroup" aria-label="Formato do mês nas versões">
              {(["numero", "nome"] as FormatoMes[]).map((f) => (
                <button
                  key={f}
                  role="radio"
                  aria-checked={formato === f}
                  onClick={() => setFormato(f)}
                  className={`flex min-h-7 items-center rounded-md px-3 font-mono text-xs font-medium transition-colors ${
                    formato === f ? "bg-secondary text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {formatarReferencia("2026-04", f)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!carregandoFontes && grupos.length === 0 ? (
          <div className="flex flex-col items-center gap-4 p-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <Database className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">Nada para mostrar neste filtro.</p>
          </div>
        ) : (
          <>
            {/* Desktop: tabela agrupada por região, na ordem do OrçaFascio */}
            <table className="hidden w-full text-sm md:table">
              <thead className="bg-secondary/60">
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Base</th>
                  <th className="px-5 py-3 font-medium">Última versão publicada</th>
                  <th className="px-5 py-3 font-medium">Versão no OrçaFascio</th>
                  <th className="px-5 py-3 font-medium">Situação</th>
                  <th className="px-5 py-3 font-medium">Última checagem</th>
                </tr>
              </thead>
              {grupos.map((g) => (
                <tbody key={g.regiao}>
                  <tr className="border-t border-border bg-secondary/30">
                    <td colSpan={5} className="px-5 py-2">
                      <span className="text-sm font-semibold text-foreground">{g.regiao}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {g.bases.length} {g.bases.length === 1 ? "base" : "bases"}
                      </span>
                    </td>
                  </tr>
                  {g.bases.map((c) => (
                    <tr
                      key={chaveBase(c)}
                      className={`border-t border-border/50 align-top transition-colors hover:bg-secondary/30 ${c.linha ? "" : "text-muted-foreground"}`}
                    >
                      <td className="px-5 py-4">{nomeBase(c)}</td>
                      <td className="px-5 py-4">{versaoPublicada(c)}</td>
                      <td className="px-5 py-4">{versaoOrcafascio(c)}</td>
                      <td className="px-5 py-4">{situacao(c)}</td>
                      <td className="px-5 py-4">{checagem(c)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>

            {/* Celular: um card por base, agrupado por região */}
            <div className="flex flex-col gap-5 p-3 md:hidden">
              {grupos.map((g) => (
                <section key={g.regiao} className="flex flex-col gap-3">
                  <h2 className="px-1 text-sm font-semibold text-foreground">{g.regiao}</h2>
                  {g.bases.map((c) => (
                    <div key={chaveBase(c)} className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
                      <div className="flex items-start justify-between gap-3">
                        {nomeBase(c)}
                        {situacao(c)}
                      </div>
                      {c.linha && versaoPublicada(c)}
                      {versaoOrcafascio(c)}
                      {c.linha && checagem(c)}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Bases;
