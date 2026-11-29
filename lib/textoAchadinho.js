import { textoSeguro } from "./security";

export function montarTextoOferta(produto, extra = "") {
  const nome = textoSeguro(produto?.titulo, 120);
  const link = String(produto?.link || "");

  // Formato oficial nativo do Mercado Livre que gera o card com miniatura:
  // "Olha o que eu encontrei! [Nome] no Mercado Livre. Entra aqui: [link]"
  if (link.includes("mercadolivre.com") || link.includes("meli.la")) {
    return `Olha o que eu encontrei! ${nome} no Mercado Livre. Entra aqui: ${link}`;
  }

  const preco = produto?.precoTxt || "";
  const de = produto?.precoDeTxt || "";
  const off = Number(produto?.desconto || 0);
  const gancho = textoSeguro(extra, 120) || "🔥 ACHADINHO";
  const linhas = [gancho, "", nome, ""];

  if (de && off) {
    linhas.push(`❌ De ${de}`);
    linhas.push(`✅ Por ${preco}`);
    linhas.push(`💥 ${off}% OFF`);
  } else if (preco) {
    linhas.push(`💰 ${preco}`);
  }

  linhas.push("", "🛒 Corre no link:", link, "", "#achadinhos #promocao #oferta");
  return linhas.join("\n");
}
