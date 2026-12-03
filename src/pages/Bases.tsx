import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, Check, Database, ExternalLink, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import StatusDot from "@/components/StatusDot";
import {
  checagemAtrasada,
  formatarDataPublicacao,
  formatarReferencia,
  montarLinhas,
  ultimaExecucao,
  type Checagem,
  type Linha,
  type Situacao,
} from "@/lib/bases";

const WORKFLOW_URL = "https://github.com/Its-Oliveira/QA-HUB/actions/workflows/bases-coletor.yml";

const situacaoInfo: Record<Situacao, { label: string; className: string }> = {
  nova_versao: { label: "Nova versão", className: "bg-warning/20 text-warning" },
  republicada: { label: "Republicada", className: "bg-warning/20 text-warning" },
  nao_informada: { label: "Informe a versão", className: "bg-muted text-muted-foreground" },
  em_dia: { label: "Em dia", className: "bg-success/20 text-success" },
  sem_leitura: { label: "Sem leitura", className: "bg-muted text-muted-foreground" },
};

const statusChecagem: Record<Checagem["status"], { label: string; color: "success" | "info" | "destructive" }> = {
  mudou: { label: "mudou", color: "info" },
  sem_mudanca: { label: "sem mudança", color: "success" },
  falhou: { label: "falhou", color: "destructive" },
};

const relativo = (iso: string | null | undefined) =>
  iso ? formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR }) : "nunca";

const Bases = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);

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
  const atrasada = !carregandoFontes && checagemAtrasada(ultima);
  const pendentes = linhas.filter((l) => l.situacao === "nova_versao" || l.situacao === "republicada").length;
  const falhas = new Set(linhas.filter((l) => l.ultimaChecagem?.status === "falhou").map((l) => l.fonte.id)).size;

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

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-foreground">Bases de Preços</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Checagem automática diária às 08:00. A automação só detecta; conferir e importar a base continuam manuais.
        </p>
      </div>

      {atrasada && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="text-sm">
            <p className="font-medium text-foreground">
              A checagem diária está atrasada{ultima ? `: a última foi ${relativo(ultima)}` : ": nenhuma checagem registrada"}.
            </p>
            <p className="text-muted-foreground mt-1">
              Enquanto isso, novas versões não são detectadas. O GitHub desliga agendamentos de repositórios públicos após 60 dias
              sem atividade.{" "}
              <a href={WORKFLOW_URL} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                Abrir o workflow e reativar ou rodar manualmente
              </a>
            </p>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-wrap gap-3 text-xs">
        <span className="rounded-md bg-secondary px-3 py-1.5 text-foreground">
          Última checagem: <strong>{relativo(ultima)}</strong>
        </span>
        <span className={`rounded-md px-3 py-1.5 ${pendentes ? "bg-warning/20 text-warning" : "bg-secondary text-foreground"}`}>
          {pendentes} {pendentes === 1 ? "base com versão nova" : "bases com versão nova"}
        </span>
        <span className={`rounded-md px-3 py-1.5 ${falhas ? "bg-destructive/20 text-destructive" : "bg-secondary text-foreground"}`}>
          {falhas} {falhas === 1 ? "fonte falhou" : "fontes falharam"} na última leitura
        </span>
      </div>

      {!carregandoFontes && linhas.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <Database className="w-6 h-6 text-primary" />
          </div>
          <p className="text-sm text-muted-foreground">Nenhuma fonte cadastrada.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Base</th>
                <th className="px-4 py-3 font-medium">Última versão publicada</th>
                <th className="px-4 py-3 font-medium">Versão no OrçaFascio</th>
                <th className="px-4 py-3 font-medium">Situação</th>
                <th className="px-4 py-3 font-medium">Última checagem</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const k = chaveLinha(l);
                const sit = situacaoInfo[l.situacao];
                const chk = l.ultimaChecagem;
                const podeMarcar = l.item?.referencia && l.situacao !== "em_dia";
                return (
                  <tr key={k} className="border-b border-border last:border-0 align-top">
                    <td className="px-4 py-3">
                      <a
                        href={l.fonte.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary"
                      >
                        {l.fonte.nome}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      {l.chave && <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">{l.chave}</span>}
                    </td>

                    <td className="px-4 py-3">
                      {l.item?.referencia ? (
                        <>
                          <div className="text-foreground">{l.item.rotulo || formatarReferencia(l.item.referencia)}</div>
                          <div className="text-xs text-muted-foreground">
                            publicada {formatarDataPublicacao(l.item.publicado_em)} · detectada {relativo(l.item.detectado_em)}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {editando === k ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="month"
                            value={valor}
                            onChange={(e) => setValor(e.target.value)}
                            aria-label="Mês de referência no OrçaFascio"
                            className="bg-secondary border border-border rounded-md px-2 py-1 text-base lg:text-xs text-foreground"
                          />
                          <button
                            disabled={salvando || !/^\d{4}-\d{2}$/.test(valor)}
                            onClick={() => salvarVersao(l, valor)}
                            aria-label="Salvar"
                            className="p-1.5 rounded-md text-success hover:bg-secondary disabled:opacity-40"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button onClick={() => setEditando(null)} aria-label="Cancelar" className="p-1.5 rounded-md text-muted-foreground hover:bg-secondary">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex items-center gap-1">
                            <span className={l.item?.versao_orcafascio ? "text-foreground" : "text-muted-foreground"}>
                              {formatarReferencia(l.item?.versao_orcafascio)}
                            </span>
                            {l.item && (
                              <button
                                onClick={() => {
                                  setEditando(k);
                                  setValor(l.item?.versao_orcafascio ?? l.item?.referencia ?? "");
                                }}
                                aria-label="Editar versão no OrçaFascio"
                                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          {podeMarcar && (
                            <button
                              disabled={salvando}
                              onClick={() => salvarVersao(l, l.item!.referencia)}
                              className="text-xs text-primary hover:underline disabled:opacity-40"
                            >
                              Marcar {formatarReferencia(l.item!.referencia)} como importada
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${sit.className}`}>{sit.label}</span>
                    </td>

                    <td className="px-4 py-3">
                      {chk ? (
                        <>
                          <div className="flex items-center gap-2">
                            <StatusDot color={statusChecagem[chk.status].color} label={statusChecagem[chk.status].label} />
                            <span className="text-xs text-muted-foreground">{relativo(chk.checado_em)}</span>
                          </div>
                          {chk.status === "falhou" && (
                            <div className="mt-1 max-w-xs text-xs text-destructive">
                              {chk.motivo}
                              {chk.conferencia_manual && " · conferir no site"}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">nunca checada</span>
                      )}
                      {l.semLeituraBoaHaDias !== null && (
                        <div className="mt-1 text-xs text-warning">sem leitura boa há {l.semLeituraBoaHaDias} dias</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Bases;
