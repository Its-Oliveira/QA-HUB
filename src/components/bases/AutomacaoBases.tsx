import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ExternalLink, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { BotaoCredenciais } from "@/components/bases/CredenciaisBases";
import {
  execucaoAtiva,
  formatarHora,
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
  const [hora, setHora] = useState(estado.agenda.hora);
  const [ativa, setAtiva] = useState(estado.agenda.ativa);

  useEffect(() => {
    if (aberto) {
      setHora(estado.agenda.hora);
      setAtiva(estado.agenda.ativa);
    }
  }, [aberto, estado.agenda.hora, estado.agenda.ativa]);

  const salvar = useMutation({
    mutationFn: () => salvarAgenda(hora, ativa),
    onSuccess: ({ agenda }) => {
      queryClient.setQueryData<EstadoAutomacao>(CHAVE, (e) => (e ? { ...e, agenda } : e));
      toast.success(agenda.ativa ? `Checagem diária agendada para ${formatarHora(agenda.hora)}.` : "Checagem diária pausada.");
      onFechar();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mudou = hora !== estado.agenda.hora || ativa !== estado.agenda.ativa;

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" /> Agendamento da checagem
          </DialogTitle>
          <DialogDescription>Escolha o horário da checagem automática diária das bases.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-secondary/40 p-3">
            <div>
              <Label htmlFor="agenda-ativa" className="text-sm font-medium">Checagem diária</Label>
              <p className="text-xs text-muted-foreground">{ativa ? "Roda todo dia no horário abaixo." : "Pausada: só roda pelo botão."}</p>
            </div>
            <Switch id="agenda-ativa" checked={ativa} onCheckedChange={setAtiva} />
          </div>

          <div className="space-y-2">
            <Label>Horário (Brasília)</Label>
            <Select value={String(hora)} onValueChange={(v) => setHora(Number(v))} disabled={!ativa}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                {Array.from({ length: 24 }, (_, h) => (
                  <SelectItem key={h} value={String(h)}>
                    {formatarHora(h)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              O GitHub começa a rodada alguns minutos depois da hora cheia e, em horários de pico, pode atrasar mais. Se você
              rodar pelo botão depois desse horário, essa conta como a checagem do dia.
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
