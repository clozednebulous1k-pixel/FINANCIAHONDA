import { textoSeguro } from "./security";

function formatarBrl(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function montarTextoOferta(produto, extra = "", cupomManual = "") {
  const nome = textoSeguro(produto?.titulo, 140);
  const preco = produto?.precoTxt || formatarBrl(produto?.preco);
  const de = produto?.precoDeTxt || formatarBrl(produto?.precoDe);
  const off = Number(produto?.desconto || 0);
  const link = String(produto?.linkCurto || produto?.link || "").trim();
  const cupom = textoSeguro(cupomManual || produto?.cupom || "", 60);
  const ganchoBruto = textoSeguro(extra, 120);
  const gancho =
    !ganchoBruto || /^🔥?\s*ACHADINHO$/i.test(ganchoBruto)
      ? "🔥 *ACHADINHO IMPERDÍVEL!*"
      : ganchoBruto;

  const linhas = [gancho, ""];

  if (nome) {
    linhas.push(`*${nome}*`, "");
  }

  if (de && preco && off >= 5) {
    linhas.push(`❌ De ~${de}~`);
    linhas.push(`✅ *Por ${preco}* 🔥 *(${off}% OFF)*`);
  } else if (de && preco) {
    linhas.push(`❌ De ~${de}~`);
    linhas.push(`✅ *Por ${preco}*`);
  } else if (preco && off >= 5) {
    linhas.push(`💰 *Por apenas ${preco}* 🔥 *(${off}% OFF)*`);
  } else if (preco) {
    linhas.push(`💰 *Por apenas ${preco}*`);
  }

  if (cupom) {
    const ehCodigo = /^[A-Z0-9_-]{3,25}$/i.test(cupom) && !/\s/.test(cupom);
    if (ehCodigo) {
      linhas.push("", `🎟️ *Código promocional:* \`${cupom.toUpperCase()}\``);
    } else {
      linhas.push("", `🎟️ *Cupom:* ${cupom} _(ative na página)_`);
    }
  }

  if (link) {
    linhas.push("", "🛒 *Garanta aqui:*", link);
  }

  linhas.push("", "⚡ _Corre que o valor pode mudar a qualquer momento!_");
  return linhas.join("\n");
}
