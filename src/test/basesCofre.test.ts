// @vitest-environment node
import { describe, it, expect } from "vitest";
import { chaveDoCofre, cifrarSenha, decifrarSenha, CofreError } from "../../supabase/functions/_shared/basesCofre";

const chaveTeste = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

describe("cofre de senhas das bases", () => {
  it("cifra e decifra, sem deixar a senha legível", async () => {
    const chave = await chaveDoCofre(chaveTeste());
    const cifrada = await cifrarSenha(chave, "sbc", "minha-senha-de-teste");
    expect(cifrada).toMatch(/^v1:[^:]+:[^:]+$/);
    expect(cifrada).not.toContain("minha-senha");
    expect(await decifrarSenha(chave, "sbc", cifrada)).toBe("minha-senha-de-teste");
  });

  it("gera um texto diferente a cada vez (IV aleatório)", async () => {
    const chave = await chaveDoCofre(chaveTeste());
    expect(await cifrarSenha(chave, "sbc", "x")).not.toBe(await cifrarSenha(chave, "sbc", "x"));
  });

  it("não abre com outra fonte nem com outra chave", async () => {
    const chave = await chaveDoCofre(chaveTeste());
    const cifrada = await cifrarSenha(chave, "sbc", "segredo");
    await expect(decifrarSenha(chave, "fde", cifrada)).rejects.toBeInstanceOf(CofreError);
    await expect(decifrarSenha(await chaveDoCofre(chaveTeste()), "sbc", cifrada)).rejects.toBeInstanceOf(CofreError);
    await expect(decifrarSenha(chave, "sbc", "lixo")).rejects.toBeInstanceOf(CofreError);
  });

  it("recusa chave ausente ou com tamanho errado", async () => {
    await expect(chaveDoCofre(undefined)).rejects.toBeInstanceOf(CofreError);
    await expect(chaveDoCofre(btoa("curta"))).rejects.toBeInstanceOf(CofreError);
    await expect(chaveDoCofre("@@@ não é base64")).rejects.toBeInstanceOf(CofreError);
  });
});
