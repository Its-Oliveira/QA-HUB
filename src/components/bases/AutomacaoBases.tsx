import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ExternalLink, Loader2, Play, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { BotaoCredenciais } from "@/components/bases/CredenciaisBases";
import {
  MAX_HORARIOS,
  execucaoAtiva,
  formatarHora,
  formatarHoras,
  horasDaAgenda,
  lerEstadoAutomacao,
  rodarAutomacao,
  salvarAgenda,
  type EstadoAutomacao,
} from "@/lib/basesAutomacao";

const CHAVE = ["bases_automacao"];
const DADOS_DA_TELA = ["bases_fontes", "bases_itens", "bases_checagens"];

/** Horário da rodada diária e última execução manual; consulta a cada 10 s enquanto algo roda. */
export function useEstadoAutomacao() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: lerEstadoAutomacao,
    retry: false,
    refetchInterval: (q) => (execucaoAtiva(q.state.data?.execucao) ? 10_000 : false),
  });
}

export function AcoesAutomacao() {
  const queryClient = useQueryClient();
  const { data: estado, error } = useEstadoAutomacao();
  const [aberto, setAberto] = useState(false);
  // Entre o clique e o GitHub criar a execução passam alguns segundos sem nada "ativo".
  const [aguardandoInicio, setAguardandoInicio] = useState(false);
  const rodando = aguardandoInicio || execucaoAtiva(estado?.execucao);

  const anterior = useRef(estado?.execucao);
  useEffect(() => {
    const antes = anterior.current;
    const agora = estado?.execucao;
    anterior.current = agora;
    if (aguardandoInicio && agora && agora.id !== antes?.id) setAguardandoInicio(false);
    // Quando a execução termina, recarrega a tabela com o resultado novo.
    if (antes && agora && antes.id === agora.id && execucaoAtiva(antes) && !execucaoAtiva(agora)) {
      DADOS_DA_TELA.forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      if (agora.conclusion === "success") toast.success("Checagem concluída. A tabela foi atualizada.");
      else toast.error("A checagem terminou com erro.", { action: { label: "Ver no GitHub", onClick: () => window.open(agora.html_url, "_blank", "noopener") } });
    }
  }, [estado?.execucao, aguardandoInicio, queryClient]);

  // Enquanto espera o GitHub criar a execução, consulta a cada 5 s (por até 2 min).
  useEffect(() => {
    if (!aguardandoInicio) return;
    const intervalo = setInterval(() => queryClient.invalidateQueries({ queryKey: CHAVE }), 5_000);
    const limite = setTimeout(() => setAguardandoInicio(false), 120_000);
    return () => {
      clearInterval(intervalo);
      clearTimeout(limite);
    };
  }, [aguardandoInicio, queryClient]);

  const rodar = useMutation({
    mutationFn: rodarAutomacao,
    onSuccess: () => {
      setAguardandoInicio(true);
      toast.success("Checagem iniciada. Leva uns 2 minutos; a tabela atualiza sozinha.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {estado?.execucao && rodando && (
        <a
          href={estado.execucao.html_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
        >
          Acompanhar no GitHub <ExternalLink className="h-3 w-3" />
        </a>
      )}
      <BotaoCredenciais />
      <Button variant="outline" onClick={() => setAberto(true)} disabled={!estado && !error}>
        <CalendarClock className="h-4 w-4" />
        Agendamento
      </Button>
      <Button onClick={() => rodar.mutate()} disabled={rodando || rodar.isPending || !!error}>
        {rodando || rodar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
        {rodando ? "Rodando…" : "Rodar automação"}
      </Button>
      {estado && <ModalAgenda aberto={aberto} onFechar={() => setAberto(false)} estado={estado} />}
    </div>
  );
}

function ModalAgenda({ aberto, onFechar, estado }: { aberto: boolean; onFechar: () => void; estado: EstadoAutomacao }) {
  const queryClient = useQueryClient();
  const salvas = horasDaAgenda(estado.agenda);
  const [horas, setHoras] = useState<number[]>(salvas);
  const [ativa, setAtiva] = useState(estado.agenda.ativa);
  const chaveSalvas = salvas.join(",");

  useEffect(() => {
    if (aberto) {
      setHoras(chaveSalvas.split(",").map(Number));
      setAtiva(estado.agenda.ativa);
    }
  }, [aberto, chaveSalvas, estado.agenda.ativa]);

  const salvar = useMutation({
    mutationFn: () => salvarAgenda(horas, ativa),
    onSuccess: ({ agenda }) => {
      queryClient.setQueryData<EstadoAutomacao>(CHAVE, (e) => (e ? { ...e, agenda } : e));
      toast.success(agenda.ativa ? `Checagem agendada para ${formatarHoras(horasDaAgenda(agenda))}.` : "Checagem diária pausada.");
      onFechar();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const ordenadas = [...horas].sort((a, b) => a - b);
  const mudou = ordenadas.join(",") !== chaveSalvas || ativa !== estado.agenda.ativa;
  const trocar = (i: number, h: number) => setHoras((atual) => atual.map((x, j) => (j === i ? h : x)));
  const remover = (i: number) => setHoras((atual) => atual.filter((_, j) => j !== i));
  // Novo horário: o primeiro livre 6 h depois do último (ou o primeiro livre do dia).
  const adicionar = () =>
    setHoras((atual) => {
      const ultimo = Math.max(...atual);
      const livre = Array.from({ length: 24 }, (_, k) => (ultimo + 6 + k) % 24).find((h) => !atual.includes(h));
      return livre === undefined ? atual : [...atual, livre];
    });

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" /> Agendamento da checagem
          </DialogTitle>
          <DialogDescription>Escolha em que horários a checagem automática das bases roda todo dia.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 p-3">
            <div>
              <Label htmlFor="agenda-ativa" className="text-sm font-medium">Checagem diária</Label>
              <p className="text-xs text-muted-foreground">
                {ativa ? `Roda todo dia às ${formatarHoras(horas)}.` : "Pausada: só roda pelo botão."}
              </p>
            </div>
            <Switch id="agenda-ativa" checked={ativa} onCheckedChange={setAtiva} />
          </div>

          <div className="space-y-2">
            <Label>Horários (Brasília)</Label>
            <ul className="space-y-2">
              {horas.map((h, i) => (
                <li key={i} className="flex items-center gap-2">
                  <Select value={String(h)} onValueChange={(v) => trocar(i, Number(v))} disabled={!ativa}>
                    <SelectTrigger className="w-32" aria-label={`Horário ${i + 1}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {Array.from({ length: 24 }, (_, x) => (
                        <SelectItem key={x} value={String(x)} disabled={x !== h && horas.includes(x)}>
                          {formatarHora(x)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {horas.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => remover(i)}
                      disabled={!ativa}
                      aria-label={`Remover o horário ${formatarHora(h)}`}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {horas.length < MAX_HORARIOS && (
              <Button variant="outline" size="sm" onClick={adicionar} disabled={!ativa}>
                <Plus className="h-4 w-4" /> Adicionar horário
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Até {MAX_HORARIOS} horários por dia. O GitHub começa a rodada alguns minutos depois da hora cheia e, em horários de
              pico, pode atrasar mais. Se você rodar pelo botão depois de um horário, essa conta como a checagem daquele horário.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={() => salvar.mutate()} disabled={!mudou || salvar.isPending}>
            {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
