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
  Clock,
  Database,
  ExternalLink,
  HelpCircle,
  Pencil,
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
  formatarDataPublicacao,
  formatarReferencia,
  montarLinhas,
  ultimaExecucao,
  type Checagem,
  type FormatoMes,
  type Linha,
  type Situacao,
} from "@/lib/bases";
import { AcoesAutomacao, useEstadoAutomacao } from "@/components/bases/AutomacaoBases";
import { formatarHora } from "@/lib/basesAutomacao";

const WORKFLOW_URL = "https://github.com/Its-Oliveira/QA-HUB/actions/workflows/bases-coletor.yml";

type Tom = "warning" | "success" | "destructive" | "primary" | "muted";

const tons: Record<Tom, { chip: string; icone: string }> = {
  warning: { chip: "bg-warning/15 text-warning ring-warning/30", icone: "bg-warning/15 text-warning" },
  success: { chip: "bg-success/15 text-success ring-success/30", icone: "bg-success/15 text-success" },
  destructive: { chip: "bg-destructive/15 text-destructive ring-destructive/30", icone: "bg-destructive/15 text-destructive" },
  primary: { chip: "bg-primary/15 text-primary ring-primary/30", icone: "bg-primary/15 text-primary" },
  muted: { chip: "bg-muted text-muted-foreground ring-border", icone: "bg-muted text-muted-foreground" },
};

const situacaoInfo: Record<Situacao, { label: string; tom: Tom; icone: LucideIcon }> = {
  nova_versao: { label: "Nova versão", tom: "warning", icone: Sparkles },
  republicada: { label: "Republicada", tom: "warning", icone: RefreshCw },
  nao_informada: { label: "Informe a versão", tom: "muted", icone: CircleDashed },
  em_dia: { label: "Em dia", tom: "success", icone: CheckCircle2 },
  sem_leitura: { label: "Sem leitura", tom: "muted", icone: HelpCircle },
};

const statusChecagem: Record<Checagem["status"], { label: string; tom: Tom; icone: LucideIcon }> = {
  mudou: { label: "Mudou", tom: "primary", icone: Sparkles },
  sem_mudanca: { label: "Sem mudança", tom: "success", icone: CheckCircle2 },
  falhou: { label: "Falhou", tom: "destructive", icone: XCircle },
};

type Filtro = "todas" | "pendencias" | "falhas";

// Preferência de quem está vendo (só neste navegador): como mostrar a versão no OrçaFascio.
const CHAVE_FORMATO = "bases:formato-versao";
const lerFormato = (): FormatoMes => {
  try {
    return localStorage.getItem(CHAVE_FORMATO) === "nome" ? "nome" : "numero";
  } catch {
    return "numero";
  }
};
const PENDENTES: Situacao[] = ["nova_versao", "republicada", "nao_informada"];

const relativo = (iso: string | null | undefined) =>
  iso ? formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR }) : "nunca";

const host = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const Chip = ({ tom, icone: Icone, children }: { tom: Tom; icone?: LucideIcon; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tons[tom].chip}`}>
    {Icone && <Icone className="h-3.5 w-3.5" />}
    {children}
  </span>
);

const Resumo = ({ icone: Icone, tom, rotulo, valor, detalhe }: { icone: LucideIcon; tom: Tom; rotulo: string; valor: ReactNode; detalhe?: string }) => (
  <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4">
    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${tons[tom].icone}`}>
      <Icone className="h-5 w-5" />
    </div>
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{rotulo}</p>
      <p className="truncate text-xl font-semibold text-foreground">{valor}</p>
      {detalhe && <p className="truncate text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  </div>
);

const Bases = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todas");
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
  const ultima = ultimaExecucao(checagens);
  const { data: automacao } = useEstadoAutomacao();
  const agendaPausada = automacao?.agenda.ativa === false;
  const atrasada = !carregandoFontes && !agendaPausada && checagemAtrasada(ultima);
  const novas = linhas.filter((l) => l.situacao === "nova_versao" || l.situacao === "republicada").length;
  const semVersao = linhas.filter((l) => l.situacao === "nao_informada").length;
  const emDia = linhas.filter((l) => l.situacao === "em_dia").length;
  const fontesComFalha = new Set(linhas.filter((l) => l.ultimaChecagem?.status === "falhou").map((l) => l.fonte.id));

  const visiveis = linhas.filter((l) =>
    filtro === "pendencias" ? PENDENTES.includes(l.situacao) : filtro === "falhas" ? fontesComFalha.has(l.fonte.id) : true,
  );
  // Agrupa por fonte: o SICRO vira um bloco com uma linha por estado.
  const grupos: Linha[][] = [];
  for (const l of visiveis) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo[0].fonte.id === l.fonte.id) ultimo.push(l);
    else grupos.push([l]);
  }

  const chaveLinha = (l: Linha) => `${l.fonte.id}:${l.chave}`;

  const salvarVersao = async (l: Linha, versao: string | null) => {
    setSalvando(true);
    const { error } = await supabase
      .from("bases_itens")
      .update({
        versao_orcafascio: versao,
        versao_orcafascio_atualizada_em: new Date().toISOString(),
        versao_orcafascio_atualizada_por: user?.id ?? null,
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
    toast.success(`${l.fonte.nome}${l.chave ? ` ${l.chave}` : ""}: versão no OrçaFascio atualizada`);
  };

  // ---- Pedaços reaproveitados na tabela (desktop) e nos cards (celular) ----

  const nomeFonte = (l: Linha, qtd: number) => (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
        <Database className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <a
          href={l.fonte.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary"
        >
          {l.fonte.nome}
          <ExternalLink className="h-3.5 w-3.5 opacity-50 group-hover:opacity-100" />
        </a>
        <p className="truncate text-xs text-muted-foreground">
          {host(l.fonte.url)}
          {qtd > 1 && ` · ${qtd} estados`}
        </p>
      </div>
    </div>
  );

  const versaoPublicada = (l: Linha) =>
    l.item?.referencia ? (
      <div className="flex items-start gap-2">
        {l.chave && (
          <span className="mt-0.5 rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground ring-1 ring-inset ring-border">
            {l.chave}
          </span>
        )}
        <div>
          <p className="font-medium text-foreground">{l.item.rotulo || formatarReferencia(l.item.referencia)}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {l.item.publicado_em && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3 w-3" /> publicada {formatarDataPublicacao(l.item.publicado_em)}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Radar className="h-3 w-3" /> detectada {relativo(l.item.detectado_em)}
            </span>
          </div>
        </div>
      </div>
    ) : (
      <span className="text-sm text-muted-foreground">Ainda não lida</span>
    );

  const versaoOrcafascio = (l: Linha) => {
    const k = chaveLinha(l);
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
            onClick={() => salvarVersao(l, valor)}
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
    const informada = l.item?.versao_orcafascio;
    const podeMarcar = l.item?.referencia && l.situacao !== "em_dia";
    return (
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-center gap-1">
          {informada ? (
            <span className="rounded-md bg-secondary px-2 py-1 text-sm font-medium text-foreground ring-1 ring-inset ring-border">
              {formatarReferencia(informada, formato)}
            </span>
          ) : (
            <span className="rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground">Não informada</span>
          )}
          {l.item && (
            <button
              onClick={() => {
                setEditando(k);
                setValor(informada ?? l.item?.referencia ?? "");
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
            onClick={() => salvarVersao(l, l.item!.referencia)}
            className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-40"
          >
            <Check className="h-3 w-3" /> Marcar {formatarReferencia(l.item!.referencia, formato)} como importada
          </button>
        )}
      </div>
    );
  };

  const situacao = (l: Linha) => {
    const s = situacaoInfo[l.situacao];
    return <Chip tom={s.tom} icone={s.icone}>{s.label}</Chip>;
  };

  const checagem = (l: Linha) => {
    const chk = l.ultimaChecagem;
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
        {l.semLeituraBoaHaDias !== null && (
          <span className="text-xs text-warning">Sem leitura boa há {l.semLeituraBoaHaDias} dias</span>
        )}
      </div>
    );
  };

  const filtros: { id: Filtro; label: string; qtd: number }[] = [
    { id: "todas", label: "Todas", qtd: linhas.length },
    { id: "pendencias", label: "Pendências", qtd: linhas.filter((l) => PENDENTES.includes(l.situacao)).length },
    { id: "falhas", label: "Falhas", qtd: linhas.filter((l) => fontesComFalha.has(l.fonte.id)).length },
  ];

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
                : `Checagem automática diária às ${formatarHora(automacao.agenda.hora)}.`}{" "}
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

      <div className="mb-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <Resumo icone={Clock} tom={atrasada ? "destructive" : "primary"} rotulo="Última checagem" valor={relativo(ultima)} detalhe="roda todo dia às 08:00" />
        <Resumo icone={Sparkles} tom={novas ? "warning" : "muted"} rotulo="Versões novas" valor={novas} detalhe="publicadas e não importadas" />
        <Resumo
          icone={XCircle}
          tom={fontesComFalha.size ? "destructive" : "muted"}
          rotulo="Fontes com falha"
          valor={fontesComFalha.size}
          detalhe="na última leitura"
        />
        <Resumo icone={CheckCircle2} tom={emDia ? "success" : "muted"} rotulo="Em dia" valor={`${emDia} de ${linhas.length}`} detalhe={semVersao ? `${semVersao} sem versão informada` : "todas informadas"} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex rounded-lg border border-border bg-card p-1">
        {filtros.map((f) => (
          <button
            key={f.id}
            onClick={() => setFiltro(f.id)}
            className={`flex min-h-9 items-center gap-2 rounded-md px-3 text-xs font-medium transition-colors ${
              filtro === f.id ? "bg-secondary text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {f.label}
            <span className={`rounded-full px-1.5 text-[10px] ${filtro === f.id ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}>{f.qtd}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>Versão no OrçaFascio:</span>
        <div className="inline-flex rounded-lg border border-border bg-card p-1" role="radiogroup" aria-label="Formato da versão no OrçaFascio">
          {(["numero", "nome"] as FormatoMes[]).map((f) => (
            <button
              key={f}
              role="radio"
              aria-checked={formato === f}
              onClick={() => setFormato(f)}
              className={`flex min-h-8 items-center rounded-md px-3 font-mono text-xs font-medium transition-colors ${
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
        <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Database className="h-6 w-6 text-primary" />
          </div>
          <p className="text-sm text-muted-foreground">
            {linhas.length === 0 ? "Nenhuma fonte cadastrada." : "Nada para mostrar neste filtro."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop: tabela agrupada por fonte */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-sm md:block">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60">
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Base</th>
                  <th className="px-5 py-3 font-medium">Última versão publicada</th>
                  <th className="px-5 py-3 font-medium">Versão no OrçaFascio</th>
                  <th className="px-5 py-3 font-medium">Situação</th>
                  <th className="px-5 py-3 font-medium">Última checagem</th>
                </tr>
              </thead>
              {grupos.map((grupo) => (
                <tbody key={grupo[0].fonte.id} className="border-t border-border">
                  {grupo.map((l, i) => (
                    <tr
                      key={chaveLinha(l)}
                      className={`align-top transition-colors hover:bg-secondary/30 ${i > 0 ? "border-t border-border/50" : ""}`}
                    >
                      {i === 0 && (
                        <td rowSpan={grupo.length} className="px-5 py-4">
                          {nomeFonte(l, grupo.length)}
                        </td>
                      )}
                      <td className="px-5 py-4">{versaoPublicada(l)}</td>
                      <td className="px-5 py-4">{versaoOrcafascio(l)}</td>
                      <td className="px-5 py-4">{situacao(l)}</td>
                      {i === 0 && (
                        <td rowSpan={grupo.length} className="px-5 py-4">
                          {checagem(l)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {/* Celular: um card por fonte */}
          <div className="flex flex-col gap-4 md:hidden">
            {grupos.map((grupo) => (
              <div key={grupo[0].fonte.id} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex flex-col gap-3 border-b border-border p-4">
                  {nomeFonte(grupo[0], grupo.length)}
                  {checagem(grupo[0])}
                </div>
                {grupo.map((l) => (
                  <div key={chaveLinha(l)} className="flex flex-col gap-3 border-b border-border/50 p-4 last:border-0">
                    <div className="flex items-start justify-between gap-3">
                      {versaoPublicada(l)}
                      {situacao(l)}
                    </div>
                    {versaoOrcafascio(l)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default Bases;
