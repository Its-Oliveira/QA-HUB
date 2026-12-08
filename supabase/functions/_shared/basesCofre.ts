// Cofre das senhas das bases com login. O Lovable não deixa o agente usar o Supabase Vault, então a
// senha é cifrada aqui com AES-256-GCM. A chave fica no secret BASES_CREDENCIAIS_CHAVE (32 bytes em
// base64), que só as Edge Functions leem; o banco guarda apenas o texto cifrado. O id da fonte entra
// como dado autenticado: um texto cifrado copiado para outra linha não abre.
// Sem APIs do Deno: a chave vem por parâmetro, para dar para testar no Vitest.

const PREFIXO = "v1";

export class CofreError extends Error {}

const paraBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function chaveDoCofre(base64: string | undefined): Promise<CryptoKey> {
  let bytes: Uint8Array;
  try {
    bytes = deBase64((base64 ?? "").trim());
  } catch {
    throw new CofreError("BASES_CREDENCIAIS_CHAVE inválida");
  }
  if (bytes.length !== 32) throw new CofreError("BASES_CREDENCIAIS_CHAVE ausente ou sem 32 bytes");
  return crypto.subtle.importKey("raw", bytes as Uint8Array<ArrayBuffer>, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function cifrarSenha(chave: CryptoKey, fonteId: string, senha: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(fonteId) },
    chave,
    new TextEncoder().encode(senha),
  ));
  return `${PREFIXO}:${paraBase64(iv)}:${paraBase64(dados)}`;
}

export async function decifrarSenha(chave: CryptoKey, fonteId: string, cifrada: string): Promise<string> {
  const [prefixo, iv, dados] = cifrada.split(":");
  if (prefixo !== PREFIXO || !iv || !dados) throw new CofreError("senha guardada em formato desconhecido");
  try {
    const claro = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: deBase64(iv), additionalData: new TextEncoder().encode(fonteId) },
      chave,
      deBase64(dados),
    );
    return new TextDecoder().decode(claro);
  } catch {
    throw new CofreError("não deu para abrir a senha guardada (a chave mudou?); salve a senha de novo");
  }
}
