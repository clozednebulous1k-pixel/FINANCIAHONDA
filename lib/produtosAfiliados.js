import { createHash } from "crypto";
import { textoSeguro } from "./security";
export { montarTextoOferta } from "./textoAchadinho";

function brl(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function descontoPct(de, por) {
  const a = Number(de);
  const b = Number(por);
  if (!a || !b || a <= b) return 0;
  return Math.round(((a - b) / a) * 100);
}

export function extrairMeliAfiliado(texto) {
  const bruto = String(texto || "").trim();
  try {
    const url = new URL(bruto);
    const tool = url.searchParams.get("matt_tool") || "";
    const word = url.searchParams.get("matt_word") || "";
    if (tool || word) return { tool, word };
  } catch {
    // não é URL
  }
  if (/^\d{4,}$/.test(bruto)) return { tool: bruto, word: "" };
  return { tool: "", word: "" };
}

const MELI_TOOL_PADRAO = "65131013";
const MELI_WORD_PADRAO = "fernandoribeirosilva2010";
const MELI_TOOL_ANTIGO = "62300245";
const MELI_WORD_ANTIGO = "bbhgadcfe38621";

function resolverMeliAfiliado(tagBruto, wordBruto) {
  const daUrl = extrairMeliAfiliado(tagBruto);
  const tRaw = daUrl.tool || textoSeguro(tagBruto, 40) || process.env.MELI_AFFILIATE_ID || "";
  const wRaw = daUrl.word || textoSeguro(wordBruto, 80) || process.env.MELI_AFFILIATE_WORD || "";
  const tool = !tRaw || tRaw === MELI_TOOL_ANTIGO ? MELI_TOOL_PADRAO : tRaw;
  const word = !wRaw || wRaw === MELI_WORD_ANTIGO ? MELI_WORD_PADRAO : wRaw;
  return { tool, word };
}

function tagsMeli(tag, word) {
  return resolverMeliAfiliado(tag, word);
}

function linkMeli(permalink, tag, word = "") {
  const base = String(permalink || "").split("?")[0];
  if (!base) return "";
  const { tool, word: mattWord } = tagsMeli(tag, word);
  if (!tool && !mattWord) return base;
  const url = new URL(base);
  if (tool) url.searchParams.set("matt_tool", tool);
  if (mattWord) url.searchParams.set("matt_word", mattWord);
  url.searchParams.set("matt_source", "affiliate");
  return url.toString();
}

function linkShopee(productLink, offerLink, shopId, itemId, tag) {
  if (offerLink) return String(offerLink);
  const id = textoSeguro(tag, 80);
  if (productLink) {
    const base = String(productLink).split("?")[0];
    return id ? `${base}?uls_trackid=${encodeURIComponent(id)}` : base;
  }
  if (shopId && itemId) {
    const base = `https://shopee.com.br/product/${shopId}/${itemId}`;
    return id ? `${base}?uls_trackid=${encodeURIComponent(id)}` : base;
  }
  return "";
}

const HEADERS_ML = {
  Accept: "text/html,application/xhtml+xml,application/json;q=0.9",
  "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

const UAS_ML = [
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  HEADERS_ML["User-Agent"],
];

function decodeHtml(valor) {
  return String(valor || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function extrairValorAndes(htmlTrecho) {
  const frac = String(htmlTrecho || "").match(/andes-money-amount__fraction[^>]*>([^<]+)/)?.[1]?.replace(/\D/g, "") || "";
  if (!frac) return 0;
  const cents = String(htmlTrecho || "").match(/andes-money-amount__cents[^>]*>([^<]+)/)?.[1]?.replace(/\D/g, "") || "00";
  return Number(`${frac}.${cents.padEnd(2, "0").slice(0, 2)}`) || 0;
}

function precoDoCard(chunk) {
  const texto = String(chunk || "");
  const prevMatch = texto.match(/<s[^>]*andes-money-amount--previous[^>]*>([\s\S]*?)<\/s>/i);
  const de = prevMatch ? extrairValorAndes(prevMatch[1]) : 0;

  const curMatch = texto.match(/poly-price__current[^>]*>([\s\S]*?)(?:poly-price__installments|<\/div>\s*<\/div>)/i);
  let preco = curMatch ? extrairValorAndes(curMatch[1]) : 0;

  if (!preco) {
    const semParcelas = texto
      .replace(/<s[^>]*andes-money-amount--previous[^>]*>[\s\S]*?<\/s>/gi, "")
      .replace(/poly-price__installments[\s\S]*/i, "");
    preco = extrairValorAndes(semParcelas);
  }
  if (!preco) return { preco: 0, de: 0 };
  return { preco, de: de > preco * 1.02 ? de : 0 };
}

function parsePolyCards(html, tag, word = "") {
  const bruto = String(html || "");
  const pedacos = bruto.includes("poly-card__portada")
    ? bruto.split(/poly-card__portada/).slice(1)
    : bruto.split(/poly-card/).slice(1);
  const produtos = [];
  const vistos = new Set();
  for (const pedaco of pedacos) {
    const titulo = decodeHtml(pedaco.match(/poly-component__title[^>]*>([^<]{5,180})/)?.[1] || "");
    const hrefBruto = pedaco.match(/href="(https:\/\/(?:www|produto)\.mercadolivre\.com\.br\/[^"]+)"/)?.[1] || "";
    const href = decodeHtml(hrefBruto).split("#")[0];
    if (!titulo || !/mercadolivre\.com\.br\//i.test(href) || /\/c\/|\/gz\/|\/cart/i.test(href)) continue;
    const id =
      href.match(/MLBU?-?\d+/i)?.[0]?.replace("-", "").toUpperCase() ||
      href.match(/\/p\/(MLB\d+)/i)?.[1]?.toUpperCase() ||
      href.split("?")[0];
    if (vistos.has(id)) continue;
    vistos.add(id);
    const { preco, de } = precoDoCard(pedaco);
    const offTxt = Number(pedaco.match(/(\d+)\s*%\s*OFF/i)?.[1] || 0);
    const cupomRaw = pedaco.match(/poly-component__coupons[^>]*>([\s\S]{0,160}?)<\/(?:div|span)/i)?.[1] || "";
    const cupom = decodeHtml(cupomRaw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).slice(0, 60);
    const imagem =
      pedaco.match(/data-src="(https:\/\/http2\.mlstatic\.com\/D_[^"]+)"/i)?.[1] ||
      pedaco.match(/src="(https:\/\/http2\.mlstatic\.com\/D_[^"]+)"/i)?.[1] ||
      pedaco.match(/https:\/\/http2\.mlstatic\.com\/D_[^"'\\\s]+\.(?:jpg|jpeg|webp|png)/i)?.[0] ||
      "";
    const item = produtoMl(
      {
        id,
        titulo,
        preco,
        de: de || (offTxt && preco ? preco / (1 - offTxt / 100) : 0),
        imagem,
        permalink: href.split("?")[0],
        cupom,
      },
      tag,
      word,
    );
    if (offTxt > item.desconto) item.desconto = offTxt;
    produtos.push(item);
  }
  return produtos;
}

function produtoMl({ id, titulo, preco, de, imagem, permalink, cupom = "" }, tag, word = "") {
  const off = descontoPct(de, preco);
  return {
    id: `ml-${id}`,
    origem: "mercadolivre",
    titulo: String(titulo || "").slice(0, 160),
    preco: Number(preco) || 0,
    precoDe: de > preco ? de : 0,
    desconto: off,
    imagem: normalizarUrlImagemMl(imagem),
    link: linkMeli(permalink, tag, word),
    precoTxt: brl(preco),
    precoDeTxt: de > preco ? brl(de) : "",
    cupom: textoSeguro(cupom, 60),
  };
}

function normalizarUrlImagemMl(url) {
  let u = String(url || "")
    .replace(/&amp;/g, "&")
    .replace("http://", "https://")
    .trim();
  if (!u) return "";
  u = u.split(" ")[0].split("#")[0];
  if (u.includes("mlstatic.com")) {
    u = u.replace(/\.webp(\?.*)?$/i, ".jpg");
    u = u.replace(/-[ISYW]\.jpg/i, "-O.jpg");
  }
  return u.slice(0, 500);
}

function filtrarOfertas(lista, soPromo) {
  return lista
    .filter((item) => item.titulo && item.link && item.preco > 0)
    .filter((item) => (soPromo ? item.desconto >= 5 : true));
}

async function buscarMercadoLivreApi(termo, tag, word = "") {
  const q = encodeURIComponent(termo || "oferta do dia");
  const headers = { ...HEADERS_ML };
  const token = process.env.MELI_ACCESS_TOKEN || "";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(
    `https://api.mercadolibre.com/sites/MLB/search?q=${q}&limit=24&status=active`,
    { cache: "no-store", headers },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const itens = Array.isArray(data?.results) ? data.results : [];
  return itens.map((item) =>
    produtoMl(
      {
        id: item.id,
        titulo: item.title,
        preco: item.price,
        de: item.original_price,
        imagem: item.thumbnail,
        permalink: item.permalink,
      },
      tag,
      word,
    ),
  );
}

function slugBusca(termo) {
  const slug = String(termo || "ofertas")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "ofertas";
}

async function buscarMercadoLivreListado(termo, tag, word = "") {
  const html = await htmlMercadoLivre(`https://lista.mercadolivre.com.br/${slugBusca(termo)}`);
  const cards = parsePolyCards(html, tag, word);
  if (cards.length) return cards;

  const produtos = [];
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const bloco of ldBlocks) {
    try {
      const json = JSON.parse(bloco[1]);
      const lista = json?.["@type"] === "ItemList" ? json.itemListElement : json?.itemListElement;
      const itens = Array.isArray(lista) ? lista : [];
      for (const row of itens) {
        const item = row?.item || row;
        const offer = item?.offers || {};
        const permalink = offer.url || item.url || "";
        const id = String(permalink).match(/MLB-?\d+/)?.[0]?.replace("-", "") || permalink;
        produtos.push(
          produtoMl(
            {
              id,
              titulo: item.name,
              preco: Number(offer.price || offer.lowPrice || 0),
              de: Number(offer.highPrice || 0),
              imagem: Array.isArray(item.image) ? item.image[0] : item.image,
              permalink,
            },
            tag,
            word,
          ),
        );
      }
    } catch {
      // ignora JSON-LD inválido
    }
  }

  return produtos;
}

const UAS_OG = [
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "WhatsApp/2.23.20.0",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
];

/**
 * Método padrão dos bots de ofertas e do próprio WhatsApp:
 * lê as metatags Open Graph (og:image, og:title, og:url, preço) da página real do produto.
 */
export async function buscarMetadadosOgMl(url) {
  const alvo = String(url || "").trim();
  if (!/^https?:\/\//i.test(alvo)) return null;
  for (const ua of UAS_OG) {
    try {
      const res = await fetch(alvo, {
        cache: "no-store",
        redirect: "follow",
        headers: {
          "User-Agent": ua,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "pt-BR,pt;q=0.9",
        },
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (/account-verification/i.test(html)) continue;
      const ogImg =
        html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
        html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1] ||
        "";
      const mlImg = ogImg && ogImg.includes("mlstatic.com") && !ogImg.includes("frontend-assets")
        ? ogImg
        : html.match(/https:\/\/http2\.mlstatic\.com\/D_NQ_NP_[^"'\\\s]+\.(?:jpg|jpeg|png|webp)/i)?.[0] || "";
      const titulo = decodeHtml(
        html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
        html.match(/content=["']([^"']+)["'][^>]*property=["']og:title["']/i)?.[1] ||
        html.match(/<h1[^>]*>([^<]{6,180})<\/h1>/i)?.[1] ||
        html.match(/<title>([^<]{6,180})<\/title>/i)?.[1] ||
        "",
      ).replace(/\s*[-|]\s*Mercado\s*Livre.*$/i, "").trim();
      const preco = Number(
        html.match(/property=["']product:price:amount["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
        html.match(/itemprop=["']price["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
        html.match(/"price"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i)?.[1] ||
        0,
      );
      const permalink =
        html.match(/property=["']og:url["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
        res.url ||
        alvo;
      if (mlImg || titulo) {
        return {
          titulo,
          imagem: normalizarUrlImagemMl(mlImg),
          preco,
          permalink: decodeHtml(permalink).split("?")[0],
        };
      }
    } catch {
      // próximo User-Agent
    }
  }
  return null;
}

async function itemMercadoLivre(id, tag, word = "", urlOriginal = "") {
  const mlb = String(id || "").replace(/-/g, "").toUpperCase();
  if (/^MLB\d+$/.test(mlb)) {
    try {
      const res = await fetch(`https://api.mercadolibre.com/items/${mlb}`, {
        cache: "no-store",
        headers: HEADERS_ML,
      });
      if (res.ok) {
        const item = await res.json();
        if (item?.id) {
          return produtoMl(
            {
              id: item.id,
              titulo: item.title,
              preco: item.price,
              de: item.original_price,
              imagem: item.pictures?.[0]?.secure_url || item.pictures?.[0]?.url || item.secure_thumbnail || item.thumbnail,
              permalink: item.permalink,
            },
            tag,
            word,
          );
        }
      }
    } catch {
      // API fechada
    }
  }

  const alvo = urlOriginal && /^https?:\/\//i.test(urlOriginal)
    ? urlOriginal
    : (/^MLB\d+$/.test(mlb) ? `https://www.mercadolivre.com.br/p/${mlb}` : "");
  if (!alvo) return null;

  const og = await buscarMetadadosOgMl(alvo);
  if (og?.titulo) {
    const idFinal = mlb || og.permalink.match(/MLBU?\d+/i)?.[0]?.toUpperCase() || alvo;
    return produtoMl(
      {
        id: idFinal,
        titulo: og.titulo,
        preco: og.preco,
        de: 0,
        imagem: og.imagem,
        permalink: og.permalink,
      },
      tag,
      word,
    );
  }
  return null;
}

function idsMlbDoHtml(html) {
  const ids = new Set();
  for (const m of String(html || "").matchAll(/MLB-?(\d{8,13})/gi)) {
    ids.add(`MLB${m[1]}`);
  }
  return [...ids];
}

async function htmlMercadoLivre(url) {
  let ultimoErro = "Falha ao abrir o Mercado Livre";
  for (const ua of UAS_ML) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        redirect: "follow",
        headers: {
          ...HEADERS_ML,
          Accept: "text/html,application/xhtml+xml",
          "User-Agent": ua,
          Referer: "https://www.mercadolivre.com.br/",
        },
      });
      if (!res.ok) {
        ultimoErro = `HTTP ${res.status}`;
        continue;
      }
      const html = await res.text();
      if (/account-verification/i.test(html) || html.length < 15000) {
        ultimoErro = "página de verificação";
        continue;
      }
      return html;
    } catch (error) {
      ultimoErro = error.message || "rede";
    }
  }
  throw new Error(ultimoErro);
}

async function detalhesItensMlb(ids, tag, word = "") {
  const unicos = [...new Set(ids)].slice(0, 80);
  const produtos = [];
  for (let i = 0; i < unicos.length; i += 20) {
    const lote = unicos.slice(i, i + 20);
    try {
      const res = await fetch(`https://api.mercadolibre.com/items?ids=${lote.join(",")}`, {
        cache: "no-store",
        headers: HEADERS_ML,
      });
      if (!res.ok) continue;
      const data = await res.json();
      const linhas = Array.isArray(data) ? data : [];
      for (const linha of linhas) {
        const item = linha?.body || linha;
        if (!item?.id || item.status === "paused") continue;
        produtos.push(
          produtoMl(
            {
              id: item.id,
              titulo: item.title,
              preco: item.price,
              de: item.original_price,
              imagem: item.secure_thumbnail || item.thumbnail || item.pictures?.[0]?.secure_url,
              permalink: item.permalink,
            },
            tag,
            word,
          ),
        );
      }
    } catch {
      // lote bloqueado
    }
  }
  return produtos;
}

function ranquearPrecoBom(lista) {
  return [...lista].sort((a, b) => {
    const da = Number(a.desconto || 0);
    const db = Number(b.desconto || 0);
    if (db !== da) return db - da;
    const pa = Number(a.preco || 0);
    const pb = Number(b.preco || 0);
    return pa - pb;
  });
}

// Fallback de emergência apenas com produtos e fotos REAIS verificados (HTTP 200 image/jpeg)
const OFERTAS_CAMPEAS = [
  {
    id: "MLB66271625",
    titulo: "Philco PAF15C Fritadeira Air Fryer Oven 15 Litros Redstone 10 Funções Preta",
    preco: 479.0,
    precoDe: 703.0,
    desconto: 32,
    imagem: "https://http2.mlstatic.com/D_NQ_NP_752065-MLA111373483064_052026-O.jpg",
    permalink: "https://www.mercadolivre.com.br/philco-paf15c-fritadeira-air-fryer-oven-15-litros-revestimento-redstone-porta-removivel-luz-interna-10-funcoes-preta/p/MLB66271625",
  },
];

// 28 vitrines oficiais ativas do Mercado Livre (~287+ produtos reais únicos com fotos reais)
// Divididas em 4 lotes de 7 vitrines para rotacionar o dia inteiro sem repetir e sem dar timeout
const LOTES_SOCIAIS_ML = [
  [
    "https://www.mercadolivre.com.br/social/cupom",
    "https://www.mercadolivre.com.br/social/ofertas",
    "https://www.mercadolivre.com.br/social/topofertas",
    "https://www.mercadolivre.com.br/social/achadinhos",
    "https://www.mercadolivre.com.br/social/eletro",
    "https://www.mercadolivre.com.br/social/gamer",
    "https://www.mercadolivre.com.br/social/beleza",
  ],
  [
    "https://www.mercadolivre.com.br/social/compras",
    "https://www.mercadolivre.com.br/social/ofertasml",
    "https://www.mercadolivre.com.br/social/decoracao",
    "https://www.mercadolivre.com.br/social/promocao",
    "https://www.mercadolivre.com.br/social/automotivo",
    "https://www.mercadolivre.com.br/social/ferramentas",
    "https://www.mercadolivre.com.br/social/suplementos",
  ],
  [
    "https://www.mercadolivre.com.br/social/economia",
    "https://www.mercadolivre.com.br/social/melhoresofertas",
    "https://www.mercadolivre.com.br/social/cupons",
    "https://www.mercadolivre.com.br/social/utilidades",
    "https://www.mercadolivre.com.br/social/descontos",
    "https://www.mercadolivre.com.br/social/eletronicos",
    "https://www.mercadolivre.com.br/social/informatica",
  ],
  [
    "https://www.mercadolivre.com.br/social/promo",
    "https://www.mercadolivre.com.br/social/promos",
    "https://www.mercadolivre.com.br/social/lar",
    "https://www.mercadolivre.com.br/social/achadosml",
    "https://www.mercadolivre.com.br/social/achadinhosml",
    "https://www.mercadolivre.com.br/social/mercadolivre",
    "https://www.mercadolivre.com.br/social/dicas",
  ],
];

export const TOTAL_LOTES_ML = LOTES_SOCIAIS_ML.length;

async function htmlSocialMl(url) {
  const res = await fetch(url, {
    cache: "no-store",
    redirect: "follow",
    headers: {
      ...HEADERS_ML,
      Accept: "text/html,application/xhtml+xml",
      Referer: "https://www.mercadolivre.com.br/",
    },
  });
  const html = await res.text();
  if (!html || html.length < 15000 || !html.includes("poly-card__portada")) {
    throw new Error(`sem cards (${res.status})`);
  }
  return html;
}

async function buscarOfertasSociaisMeli(tag, word = "", lote = 0) {
  const idx = ((Number(lote) || 0) % LOTES_SOCIAIS_ML.length + LOTES_SOCIAIS_ML.length) % LOTES_SOCIAIS_ML.length;
  const urlsLote = LOTES_SOCIAIS_ML[idx];
  const resultados = await Promise.allSettled(urlsLote.map((u) => htmlSocialMl(u)));
  const lista = [];
  const vistos = new Set();
  for (const r of resultados) {
    if (r.status !== "fulfilled") continue;
    for (const item of parsePolyCards(r.value, tag, word)) {
      if (!item.imagem || !item.link || !item.titulo) continue;
      if (vistos.has(item.id)) continue;
      vistos.add(item.id);
      lista.push(item);
    }
  }
  return lista;
}

async function roboPrecosBonsMeli(tag, word = "", lote = 0) {
  const sociais = await buscarOfertasSociaisMeli(tag, word, lote);

  const paginas = [
    "https://www.mercadolivre.com.br/ofertas",
    "https://lista.mercadolivre.com.br/ofertas-do-dia",
  ];
  const htmls = await Promise.allSettled(paginas.map((url) => htmlMercadoLivre(url)));
  const ids = new Set();
  const extras = [];

  for (const r of htmls) {
    if (r.status !== "fulfilled") continue;
    extras.push(...parsePolyCards(r.value, tag, word));
    for (const id of idsMlbDoHtml(r.value)) ids.add(id);
    try {
      extras.push(...buscarMercadoLivreListadoFromHtml(r.value, tag, word));
    } catch {
      // segue
    }
  }

  const detalhados = ids.size ? await detalhesItensMlb([...ids], tag, word) : [];
  const base = [...sociais, ...detalhados, ...extras];
  const limpos = filtrarOfertas(base, false).filter((item) => Boolean(item.imagem));
  const comDesconto = limpos.filter((item) => item.desconto >= 15);
  const baratos = limpos.filter((item) => item.preco > 0 && item.preco <= 120).slice(0, 20);
  const unicos = new Map();
  for (const item of [...comDesconto, ...baratos, ...limpos]) {
    if (!unicos.has(item.id)) unicos.set(item.id, item);
  }
  const encontradas = ranquearPrecoBom([...unicos.values()]).slice(0, 60);
  if (encontradas.length >= 3) {
    return encontradas;
  }
  const prontas = OFERTAS_CAMPEAS.map((p) => produtoMl(p, tag, word));
  return [...encontradas, ...prontas];
}

function buscarMercadoLivreListadoFromHtml(html, tag, word = "") {
  const produtos = [];
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const bloco of ldBlocks) {
    try {
      const json = JSON.parse(bloco[1]);
      const lista = json?.["@type"] === "ItemList" ? json.itemListElement : json?.itemListElement;
      const itens = Array.isArray(lista) ? lista : [];
      for (const row of itens) {
        const item = row?.item || row;
        const offer = item?.offers || {};
        const permalink = offer.url || item.url || "";
        const id = String(permalink).match(/MLB-?\d+/)?.[0]?.replace("-", "") || permalink;
        produtos.push(
          produtoMl(
            {
              id,
              titulo: item.name,
              preco: Number(offer.price || offer.lowPrice || 0),
              de: Number(offer.highPrice || 0),
              imagem: Array.isArray(item.image) ? item.image[0] : item.image,
              permalink,
            },
            tag,
            word,
          ),
        );
      }
    } catch {
      // ignora JSON-LD inválido
    }
  }
  return produtos;
}

async function buscarMercadoLivre(termo, soPromo, tag, word = "") {
  try {
    const api = await buscarMercadoLivreApi(termo, tag, word);
    const ok = filtrarOfertas(api, soPromo);
    if (ok.length) return ok;
  } catch {
    // API pública do ML passou a exigir token / devolve 403
  }
  try {
    const listado = await buscarMercadoLivreListado(termo, tag, word);
    const ids = listado
      .map((p) => String(p.id || p.link || "").match(/MLB-?\d+/i)?.[0]?.replace("-", "").toUpperCase())
      .filter(Boolean);
    if (ids.length) {
      const detalhados = await detalhesItensMlb(ids, tag, word);
      if (detalhados.length) return filtrarOfertas(detalhados, soPromo);
    }
    const okListado = filtrarOfertas(listado, false);
    if (okListado.length) return okListado;
  } catch {
    // lista.mercadolivre bloqueada por verificação JS
  }

  // Fallback real ao vivo: busca nas vitrines oficiais /social do Mercado Livre e prioriza o termo
  const reais = await buscarOfertasSociaisMeli(tag, word);
  const palavras = String(termo || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (palavras.length) {
    const batem = reais.filter((item) => {
      const t = String(item.titulo || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return palavras.some((w) => t.includes(w));
    });
    if (batem.length) return ranquearPrecoBom(batem);
  }
  return ranquearPrecoBom(reais);
}

function idsShopeeNaUrl(url) {
  const texto = String(url || "");
  const a = texto.match(/i\.(\d+)\.(\d+)/);
  if (a) return { shopId: a[1], itemId: a[2] };
  const b = texto.match(/product\/(\d+)\/(\d+)/);
  if (b) return { shopId: b[1], itemId: b[2] };
  return null;
}

export async function importarProdutoPorUrl(url, { meliTag = "", meliWord = "", shopeeTag = "" } = {}) {
  const bruto = textoSeguro(url, 500);
  if (!bruto) throw new Error("Cole o link da oferta");

  const tagsUrl = extrairMeliAfiliado(bruto);
  const { tool, word } = resolverMeliAfiliado(meliTag || tagsUrl.tool, meliWord || tagsUrl.word);

  if (/\/social\//i.test(bruto) && (tagsUrl.tool || tagsUrl.word)) {
    const err = new Error("Esse é o seu perfil de afiliado, não um produto. Os IDs foram reconhecidos: cole em Links e salve.");
    err.meli = { tool: tagsUrl.tool, word: tagsUrl.word };
    throw err;
  }

  let alvo = bruto;
  if (/meli\.la\//i.test(bruto)) {
    try {
      const res = await fetch(bruto, { method: "GET", redirect: "follow", cache: "no-store", headers: HEADERS_ML });
      alvo = res.url || bruto;
    } catch {
      alvo = bruto;
    }
  }

  if (/mercadolivre|mercadolibre|meli\.la/i.test(alvo) || /mercadolivre|mercadolibre/i.test(bruto)) {
    const id = alvo.match(/MLBU?-?\d+/i)?.[0] || "";
    const item = await itemMercadoLivre(id, tool, word, alvo);
    if (!item) throw new Error("Não deu para ler esse link do Mercado Livre. Cole o link do produto, não o perfil social.");
    return item;
  }

  if (/shopee\.com/i.test(bruto)) {
    const ids = idsShopeeNaUrl(bruto);
    if (!ids) throw new Error("Link da Shopee inválido");
    const tag = shopeeTag || process.env.SHOPEE_AFFILIATE_ID || "";
    const link = linkShopee("", "", ids.shopId, ids.itemId, tag);
    return {
      id: `shopee-${ids.shopId}-${ids.itemId}`,
      origem: "shopee",
      titulo: `Produto Shopee ${ids.itemId}`,
      preco: 0,
      precoDe: 0,
      desconto: 0,
      imagem: "",
      link,
      precoTxt: "",
      precoDeTxt: "",
    };
  }

  throw new Error("Use um link do Mercado Livre ou da Shopee");
}

function assinaturaShopee(appId, secret, timestamp, payload) {
  return createHash("sha256")
    .update(`${appId}${timestamp}${payload}${secret}`)
    .digest("hex");
}

async function buscarShopeeOficial(termo, soPromo, tag) {
  const appId = process.env.SHOPEE_APP_ID || "";
  const secret = process.env.SHOPEE_SECRET || "";
  if (!appId || !secret) return null;

  const query = `query ProductOffer($keyword: String, $page: Int, $limit: Int, $sortType: Int) {
    productOfferV2(keyword: $keyword, page: $page, limit: $limit, sortType: $sortType) {
      nodes {
        productName
        itemId
        shopId
        imageUrl
        offerLink
        productLink
        priceMin
        priceDiscountRate
      }
    }
  }`;
  const payload = JSON.stringify({
    query,
    variables: {
      keyword: termo || "oferta",
      page: 1,
      limit: 20,
      sortType: 1,
    },
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const res = await fetch("https://open-api.affiliate.shopee.com.br/graphql", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      Authorization: assinaturaShopee(appId, secret, timestamp, payload),
      Timestamp: String(timestamp),
      Appid: appId,
    },
    body: payload,
  });
  if (!res.ok) throw new Error(`Shopee afiliado HTTP ${res.status}`);
  const data = await res.json();
  const nodes = data?.data?.productOfferV2?.nodes || [];
  return nodes
    .map((item) => {
      const raw = Number(item.priceMin || 0);
      const precoReais = raw > 1000 ? raw / 100000 : raw;
      const off = Number(item.priceDiscountRate || 0);
      return {
        id: `shopee-${item.shopId}-${item.itemId}`,
        origem: "shopee",
        titulo: String(item.productName || "").slice(0, 160),
        preco: precoReais,
        precoDe: 0,
        desconto: off,
        imagem: String(item.imageUrl || ""),
        link: linkShopee(item.productLink, item.offerLink, item.shopId, item.itemId, tag),
        precoTxt: brl(precoReais),
        precoDeTxt: "",
      };
    })
    .filter((item) => item.titulo && item.link)
    .filter((item) => (soPromo ? item.desconto >= 5 : true));
}

async function buscarShopeePublico(termo, soPromo, tag) {
  const q = encodeURIComponent(termo || "oferta");
  const res = await fetch(
    `https://shopee.com.br/api/v4/search/search_items?by=relevancy&keyword=${q}&limit=20&newest=0&order=desc&page_type=search&scenario=PAGE_GLOBAL_SEARCH&version=2`,
    {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 HondaCRM/1.0",
        Referer: "https://shopee.com.br/",
      },
    },
  );
  if (!res.ok) return [];
  const data = await res.json();
  const itens = Array.isArray(data?.items) ? data.items : [];
  return itens
    .map((row) => {
      const item = row.item_basic || row.item || row;
      const preco = Number(item.price || 0) / 100000;
      const de = Number(item.price_before_discount || 0) / 100000;
      const off = descontoPct(de, preco) || Number(item.raw_discount || 0);
      const shopId = item.shopid || item.shop_id;
      const itemId = item.itemid || item.item_id;
      return {
        id: `shopee-${shopId}-${itemId}`,
        origem: "shopee",
        titulo: String(item.name || "").slice(0, 160),
        preco,
        precoDe: de > preco ? de : 0,
        desconto: off,
        imagem: item.image ? `https://down-br.img.susercontent.com/file/${item.image}` : "",
        link: linkShopee("", "", shopId, itemId, tag),
        precoTxt: brl(preco),
        precoDeTxt: de > preco ? brl(de) : "",
      };
    })
    .filter((item) => item.titulo && item.link && item.preco > 0)
    .filter((item) => (soPromo ? item.desconto >= 5 : true));
}

const cacheLinksCurtos = new Map();

/**
 * Encurta o link de afiliado mantendo 100% intactos os parâmetros matt_tool e matt_word.
 * Usa is.gd (301 direto) com fallback da.gd (302 direto) — nunca usa serviços com VigLink/anúncio.
 */
export async function encurtarLinkAfiliado(url) {
  const alvo = String(url || "").trim();
  if (!/^https?:\/\//i.test(alvo) || alvo.length <= 35) return alvo;
  if (cacheLinksCurtos.has(alvo)) return cacheLinksCurtos.get(alvo);

  const provedores = [
    `https://is.gd/create.php?format=simple&url=${encodeURIComponent(alvo)}`,
    `https://da.gd/s?url=${encodeURIComponent(alvo)}`,
  ];

  for (const endpoint of provedores) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const res = await fetch(endpoint, { cache: "no-store", signal: ctrl.signal });
      if (!res.ok) continue;
      const curto = (await res.text()).trim();
      if (/^https:\/\/(?:is\.gd|da\.gd)\/[a-zA-Z0-9_-]{3,20}$/.test(curto)) {
        if (cacheLinksCurtos.size > 300) cacheLinksCurtos.clear();
        cacheLinksCurtos.set(alvo, curto);
        return curto;
      }
    } catch {
      // tenta próximo encurtador
    } finally {
      clearTimeout(timer);
    }
  }
  return alvo;
}

export async function buscarProdutosAfiliados({
  termo = "",
  origem = "todos",
  soPromo = true,
  robo = false,
  lote = 0,
  meliTag = "",
  meliWord = "",
  shopeeTag = "",
} = {}) {
  const q = textoSeguro(termo, 80) || "oferta do dia";
  const querMl = origem !== "shopee";
  const querShopee = origem !== "mercadolivre" && !robo;
  const avisos = [];
  let ml = [];
  let shopee = [];
  const { tool, word } = resolverMeliAfiliado(meliTag, meliWord);
  const loteAtual = ((Number(lote) || 0) % TOTAL_LOTES_ML + TOTAL_LOTES_ML) % TOTAL_LOTES_ML;

  if (querMl) {
    try {
      ml = robo
        ? await roboPrecosBonsMeli(tool, word, loteAtual)
        : await buscarMercadoLivre(q, soPromo, tool, word);
      if (robo && !ml.length) {
        avisos.push("Robô: poucas ofertas com desconto agora. Tente de novo ou cole o link do produto.");
      }
    } catch (error) {
      avisos.push("Mercado Livre: busca automática bloqueada. Cole o link da oferta abaixo.");
    }
  }

  if (querShopee) {
    try {
      const oficial = await buscarShopeeOficial(
        q,
        soPromo,
        shopeeTag || process.env.SHOPEE_AFFILIATE_ID || "",
      );
      shopee = Array.isArray(oficial)
        ? oficial
        : await buscarShopeePublico(q, soPromo, shopeeTag || process.env.SHOPEE_AFFILIATE_ID || "");
      if (!shopee.length) {
        avisos.push("Shopee: cole o link do produto ou configure SHOPEE_APP_ID e SHOPEE_SECRET na Vercel.");
      }
    } catch (error) {
      avisos.push(`Shopee: ${error.message || "falha na busca"}`);
      try {
        shopee = await buscarShopeePublico(q, soPromo, shopeeTag || process.env.SHOPEE_AFFILIATE_ID || "");
      } catch {
        shopee = [];
      }
    }
  }

  const lista = [...ml, ...shopee].sort((a, b) => (b.desconto || 0) - (a.desconto || 0));
  return { produtos: lista.slice(0, 60), avisos, loteAtual, totalLotes: TOTAL_LOTES_ML };
}
