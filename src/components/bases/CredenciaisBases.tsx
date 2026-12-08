import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  BASES_COM_LOGIN,
  listarCredenciais,
  removerCredencial,
  salvarCredencial,
  situacaoCredencial,
  testarCredencial,
  type BaseComLogin,
  type Credencial,
} from "@/lib/basesCredenciais";

const CHAVE = ["bases_credenciais"];

/** Botão "Credenciais" e o modal das bases que exigem login. */
export function BotaoCredenciais() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setAberto(true)}>
        <KeyRound className="h-4 w-4" />
        Credenciais
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" /> Credenciais das bases
            </DialogTitle>
            <DialogDescription>
              Usuário e senha das bases que exigem login. A senha fica criptografada no servidor, não volta para a tela e não
              passa pelo GitHub.
            </DialogDescription>
          </DialogHeader>
          {aberto && <ListaCredenciais />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ListaCredenciais() {
  const { data, isLoading, error } = useQuery({ queryKey: CHAVE, queryFn: listarCredenciais, retry: false });
  if (isLoading) return <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-muted-foreground" />;
  if (error) return <p className="text-sm text-destructive">{(error as Error).message}</p>;
  return (
    <div className="space-y-4">
      {BASES_COM_LOGIN.map((b) => (
        <CartaoCredencial key={b.fonteId} base={b} credencial={data?.find((c) => c.fonte_id === b.fonteId)} />
      ))}
    </div>
  );
}

function CartaoCredencial({ base, credencial }: { base: BaseComLogin; credencial?: Credencial }) {
  const queryClient = useQueryClient();
  const [usuario, setUsuario] = useState(credencial?.usuario ?? "");
  const [senha, setSenha] = useState("");
  const [ativa, setAtiva] = useState(credencial?.ativa ?? true);
  useEffect(() => {
    setUsuario(credencial?.usuario ?? "");
    setAtiva(credencial?.ativa ?? true);
  }, [credencial?.usuario, credencial?.ativa]);

  const recarregar = () => queryClient.invalidateQueries({ queryKey: CHAVE });
  const salvar = useMutation({
    mutationFn: () => salvarCredencial(base.fonteId, usuario, senha, ativa),
    onSuccess: () => {
      setSenha("");
      toast.success(`Credencial do ${base.nome} salva.`);
      recarregar();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const testar = useMutation({
    mutationFn: () => testarCredencial(base.fonteId),
    onSuccess: (r) => {
      (r.ok ? toast.success : toast.error)(r.mensagem);
      recarregar();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remover = useMutation({
    mutationFn: () => removerCredencial(base.fonteId),
    onSuccess: () => {
      setUsuario("");
      setSenha("");
      toast.success(`Credencial do ${base.nome} removida.`);
      recarregar();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (base.semSuporte) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 p-3 opacity-80">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Lock className="h-4 w-4 text-muted-foreground" /> {base.nome}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{base.semSuporte}</p>
      </div>
    );
  }

  const situacao = situacaoCredencial(credencial);
  const ocupado = salvar.isPending || testar.isPending || remover.isPending;
  const mudou = usuario.trim() !== (credencial?.usuario ?? "") || senha.length > 0 || ativa !== (credencial?.ativa ?? true);
  const id = `cred-${base.fonteId}`;

  return (
    <form
      className="space-y-3 rounded-lg border border-border p-3"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        salvar.mutate();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{base.nome}</p>
        <div className="flex items-center gap-2">
          <Label htmlFor={`${id}-ativa`} className="text-xs text-muted-foreground">Ativa</Label>
          <Switch id={`${id}-ativa`} checked={ativa} onCheckedChange={setAtiva} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-usuario`} className="text-xs">{base.rotuloUsuario}</Label>
          <Input id={`${id}-usuario`} value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-senha`} className="text-xs">Senha</Label>
          <Input
            id={`${id}-senha`}
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="new-password"
            placeholder={credencial?.tem_senha ? "Salva (deixe vazio para manter)" : ""}
          />
        </div>
      </div>
      <p className={`text-xs ${situacao.tom === "erro" ? "text-destructive" : situacao.tom === "ok" ? "text-success" : "text-muted-foreground"}`}>
        {situacao.texto}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {credencial && (
          <Button type="button" variant="ghost" size="sm" onClick={() => remover.mutate()} disabled={ocupado}>
            <Trash2 className="h-4 w-4" /> Remover
          </Button>
        )}
        {credencial?.tem_senha && (
          <Button type="button" variant="outline" size="sm" onClick={() => testar.mutate()} disabled={ocupado || mudou}>
            {testar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Testar login
          </Button>
        )}
        <Button type="submit" size="sm" disabled={ocupado || !mudou || !usuario.trim()}>
          {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Salvar
        </Button>
      </div>
    </form>
  );
}
