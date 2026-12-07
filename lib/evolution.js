const DEFAULTS = {
  url: process.env.EVOLUTION_API_URL || "http://127.0.0.1:8080",
  key: process.env.EVOLUTION_API_KEY || "",
  instance: process.env.EVOLUTION_INSTANCE || "honda-crm",
};

export function formatoBr(numero) {
  const d = String(numero || "").replace(/\D/g, "");
  const local = d.startsWith("55") && d.length >= 12 ? d.slice(2) : d;
  if (local.length === 11) return `${local.slice(0, 2)} ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `${local.slice(0, 2)} ${local.slice(2, 6)}-${local.slice(6)}`;
  return local || "";
}

export function contaWhatsapp(conta = "honda") {
  if (typeof conta === "string" && conta.startsWith("afiliados")) {
    const sufixo = conta === "afiliados" ? "" : conta.replace("afiliados-", "").replace("afiliados_", "");
    const baseInst = process.env.EVOLUTION_INSTANCE_AFILIADOS || "afiliados-crm";
    // Se o identificador já for um nome completo de instância criada na Evolution (ex: afiliados-11952025568 ou afiliados-crm)
    const instName = conta.includes(baseInst)
      ? conta
      : (sufixo && sufixo.length > 5 ? conta : (sufixo ? `${baseInst}-${sufixo}` : baseInst));
    let numPadrao = "5511952025568";
    if (sufixo.includes("92603") || sufixo === "2" || sufixo === "chip2") numPadrao = "5511926031750";
    if (sufixo.includes("92900") || sufixo === "3" || sufixo === "chip3") numPadrao = "5511929009134";
    if (sufixo.includes("95202")) numPadrao = "5511952025568";
    if (/^\d{10,13}$/.test(sufixo)) {
      numPadrao = sufixo.startsWith("55") ? sufixo : `55${sufixo}`;
    }
    const numero = process.env[`EVOLUTION_NUMBER_AFILIADOS_${sufixo}`] || numPadrao;
    const titulo = `WhatsApp Afiliados (${formatoBr(numero) || instName})`;
    return {
      id: conta,
      instance: instName,
      numero,
      titulo,
      formato: formatoBr(numero) || instName,
    };
  }
  if (conta === "agencia" || conta === "curriculo") {
    const num = process.env.EVOLUTION_NUMBER_AGENCIA || process.env.EVOLUTION_NUMBER_AFILIADOS || "5511952025568";
    return {
      id: "agencia",
      instance: process.env.EVOLUTION_INSTANCE_AGENCIA || process.env.EVOLUTION_INSTANCE_AFILIADOS || "afiliados-crm",
      numero: num,
      titulo: conta === "curriculo" ? "WhatsApp Currículo" : "WhatsApp Agência",
      formato: formatoBr(num) || "11 95202-5568",
    };
  }
  if (typeof conta === "string" && conta && conta !== "honda" && /^[a-zA-Z0-9_-]{2,64}$/.test(conta)) {
    const digitos = conta.replace(/\D/g, "");
    const numero = digitos.length >= 10 ? (digitos.startsWith("55") ? digitos : `55${digitos}`) : "";
    return {
      id: conta,
      instance: conta,
      numero,
      titulo: `WhatsApp (${formatoBr(numero) || conta})`,
      formato: formatoBr(numero) || conta,
    };
  }
  return {
    id: "honda",
    instance: process.env.EVOLUTION_INSTANCE || DEFAULTS.instance,
    numero: process.env.EVOLUTION_NUMBER || "5511947539917",
    titulo: "WhatsApp Business",
    formato: "11 94753-9917",
  };
}

function baseUrl() {
  return String(DEFAULTS.url || "").replace(/\/$/, "");
}

export function evolutionConfigurado() {
  return Boolean(baseUrl() && DEFAULTS.key && DEFAULTS.instance);
}

/** Em Vercel, localhost da Evolution não responde — não tenta checar Zap lá. */
export function evolutionRemota() {
  const url = baseUrl();
  if (!evolutionConfigurado()) return false;
  return !/127\.0\.0\.1|localhost/i.test(url);
}

export function nomeInstancia(conta = "honda") {
  return contaWhatsapp(conta).instance;
}

function msgAbort(error, fallback = "Demorou demais, tenta de novo") {
  const nome = error?.name || "";
  const msg = String(error?.message || "");
  if (
    nome === "AbortError" ||
    /aborted|abort|timed?\s*out|demorou/i.test(msg)
  ) {
    return fallback;
  }
  return msg || fallback;
}

async function evoFetch(path, { method = "GET", body, timeoutMs = 25000 } = {}) {
  if (!evolutionConfigurado()) {
    throw new Error("Evolution API não configurada");
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      method,
      headers: {
        apikey: DEFAULTS.key,
        "Content-Type": "application/json",
        "bypass-tunnel-reminder": "true",
        "User-Agent": "HondaCRM/1.0",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: ctrl.signal,
    });
  } catch (error) {
    const err = new Error(msgAbort(error, "WhatsApp demorou pra responder. Tenta de novo."));
    err.status = 504;
    throw err;
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const bruto = data?.response?.message || data?.message || data?.error || data?.raw;
    const extraido = Array.isArray(bruto) ? bruto.filter(Boolean).join(" ") : bruto;
    let msg = typeof extraido === "string" && extraido.trim() ? extraido.trim() : `HTTP ${res.status}`;
    if (res.status === 400 || /^bad request$/i.test(msg)) {
      msg = "Esse número não está no WhatsApp (telefone fixo ou inválido).";
    }
    const err = new Error(msgAbort({ message: msg }, msg));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function healthCheck() {
  try {
    const res = await fetch(`${baseUrl()}`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listarInstancias() {
  return evoFetch("/instance/fetchInstances");
}

export async function listarInstanciasNormalizadas() {
  const raw = await listarInstancias();
  const lista = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.data)
      ? raw.data
      : Array.isArray(raw?.instances)
        ? raw.instances
        : [];
  const hondaInst = process.env.EVOLUTION_INSTANCE || DEFAULTS.instance;
  return lista
    .map((row) => {
      const inst = row?.instance || row || {};
      const instanceName = String(inst.instanceName || inst.name || row?.name || "").trim();
      const stateRaw = String(
        inst.connectionStatus ||
        inst.state ||
        inst.status ||
        row?.connectionStatus ||
        row?.state ||
        row?.status ||
        "close",
      ).toLowerCase();
      const connected = stateRaw === "open" || stateRaw === "connected";
      const ownerRaw = String(inst.ownerJid || inst.owner || row?.ownerJid || row?.owner || inst.number || row?.number || "");
      const ownerDigits = ownerRaw.split("@")[0].replace(/\D/g, "");
      const numeroFormatado = ownerDigits.length >= 10 ? formatoBr(ownerDigits) : "";
      const profileName = String(inst.profileName || row?.profileName || "").trim();
      return {
        instanceName,
        connected,
        state: stateRaw,
        ownerDigits,
        numeroFormatado,
        profileName,
        isHonda: instanceName === hondaInst,
      };
    })
    .filter((item) => Boolean(item.instanceName));
}

export async function estadoConexao(conta = "honda") {
  return evoFetch(`/instance/connectionState/${nomeInstancia(conta)}`);
}

export async function criarInstancia(conta = "honda") {
  const cfg = contaWhatsapp(conta);
  const body = {
    instanceName: cfg.instance,
    qrcode: true,
    integration: "WHATSAPP-BAILEYS",
  };
  return evoFetch("/instance/create", {
    method: "POST",
    body,
  });
}

export async function conectarInstancia(conta = "honda") {
  return evoFetch(`/instance/connect/${nomeInstancia(conta)}`);
}

export async function garantirInstancia(conta = "honda") {
  try {
    const estado = await estadoConexao(conta);
    return { criada: false, estado };
  } catch (error) {
    if (error.status === 404 || error.status === 400 || (error.message && /not found|não encontrada/i.test(error.message))) {
      try {
        const criada = await criarInstancia(conta);
        return { criada: true, estado: criada };
      } catch (errCriar) {
        // Se já existia ou conflitou, segue
        return { criada: false, estado: null, err: errCriar.message };
      }
    }
    throw error;
  }
}

export async function obterQr(conta = "honda") {
  await garantirInstancia(conta);
  try {
    const estado = await estadoConexao(conta);
    const state = estado?.instance?.state || estado?.state || "";
    if (state === "open" || state === "connected") {
      return { connected: true, state: "open", qrcode: null };
    }
  } catch {
    // segue para connect
  }
  let data = null;
  try {
    data = await conectarInstancia(conta);
  } catch (errConnect) {
    // Tenta reconectar ou buscar conexão
    data = errConnect.data || { error: errConnect.message };
  }

  const base64 =
    data?.base64 ||
    data?.qrcode?.base64 ||
    data?.qrcode?.code ||
    (typeof data?.qrcode === "string" ? data.qrcode : null) ||
    (typeof data?.code === "string" ? data.code : null) ||
    (data?.pairingCode ? `code:${data.pairingCode}` : null) ||
    null;
  const isConnected = data?.instance?.state === "open" || data?.state === "open";
  return {
    connected: isConnected,
    state: data?.instance?.state || data?.state || "connecting",
    qrcode: isConnected ? null : base64,
    pairingCode: data?.pairingCode || null,
    raw: data,
  };
}

/** Confere se o número tem WhatsApp. ok=false = API falhou (não tratar como sem Zap). */
export async function numeroTemWhatsapp(numero, conta = "honda") {
  const digits = String(numero || "").replace(/\D/g, "");
  if (digits.length < 12) return { ok: true, exists: false, numero: digits };
  const mapa = await checarNumerosWhatsapp([digits], conta);
  const item = mapa.get(digits);
  if (!item) return { ok: false, exists: true, numero: digits };
  return { ok: true, exists: item.exists, numero: item.numero, raw: item.raw };
}

/** Checa vários números de uma vez. Retorna Map<digits, {exists, numero}>. */
export async function checarNumerosWhatsapp(numeros, conta = "honda") {
  const lista = [
    ...new Set(
      (Array.isArray(numeros) ? numeros : [])
        .map((n) => String(n || "").replace(/\D/g, ""))
        .filter((d) => d.length >= 12 && d.length <= 13),
    ),
  ].slice(0, 40);
  const out = new Map();
  if (!lista.length) return out;
  const data = await evoFetch(`/chat/whatsappNumbers/${nomeInstancia(conta)}`, {
    method: "POST",
    body: { numbers: lista },
    timeoutMs: 15000,
  });
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.numbers)
      ? data.numbers
      : Array.isArray(data?.data)
        ? data.data
        : [];
  if (!rows.length) {
    throw new Error("Checagem WhatsApp sem resposta");
  }

  function acharRow(digits) {
    const limpo = (v) => String(v || "").replace(/\D/g, "");
    const direto = rows.find((x) => limpo(x?.number) === digits);
    if (direto) return direto;
    const porJid = rows.find((x) => limpo(x?.jid).includes(digits.slice(-8)));
    if (porJid) return porJid;
    return rows.find((x) => {
      const n = limpo(x?.number) || limpo(x?.jid);
      return n && (n.endsWith(digits.slice(-8)) || digits.endsWith(n.slice(-8)));
    });
  }

  for (const digits of lista) {
    const item = acharRow(digits);
    if (!item) {
      out.set(digits, { exists: false, numero: digits, raw: null });
      continue;
    }
    const flag = item?.exists ?? item?.isWhatsApp ?? item?.whatsapp;
    const doJid = String(item?.jid || "")
      .split("@")[0]
      .replace(/\D/g, "");
    const exists =
      flag === true ||
      flag === "true" ||
      flag === 1 ||
      (flag == null && Boolean(doJid)) ||
      (flag !== false && flag !== "false" && Boolean(doJid));
    out.set(digits, {
      exists: Boolean(exists),
      numero: exists && doJid.length >= 12 ? doJid : digits,
      raw: item,
    });
  }
  return out;
}

/** Mantém só empresas cujo número existe no WhatsApp (Evolution). */
export async function filtrarEmpresasComWhatsapp(empresas, conta = "agencia") {
  const lista = Array.isArray(empresas) ? empresas : [];
  if (!lista.length) return [];
  const e164s = lista.map((e) => {
    const local = String(e?.whatsapp || "").replace(/\D/g, "");
    return local.startsWith("55") ? local : `55${local}`;
  });
  let mapa;
  try {
    mapa = await checarNumerosWhatsapp(e164s, conta);
  } catch {
    // Check fora: libera celular do mapa; o envio confirma (400 = sem Zap)
    return lista.filter((e) => e.whatsappOk).slice(0, 10);
  }
  const ok = [];
  for (let i = 0; i < lista.length; i += 1) {
    const emp = lista[i];
    const key = e164s[i];
    const info = mapa.get(key);
    if (!info?.exists) continue;
    const local = String(info.numero || key).replace(/\D/g, "").replace(/^55/, "");
    ok.push({
      ...emp,
      whatsapp: local.slice(0, 11),
      whatsappOk: true,
      motivo: emp.motivo ? `${emp.motivo} · Zap ok` : "WhatsApp confirmado",
    });
  }
  // Se a API marcou todos como false (formato estranho), não zera o lote
  if (!ok.length && lista.some((e) => e.whatsappOk)) {
    return lista.filter((e) => e.whatsappOk).slice(0, 10);
  }
  return ok;
}

export async function enviarTexto(numero, texto, conta = "honda") {
  return evoFetch(`/message/sendText/${nomeInstancia(conta)}`, {
    method: "POST",
    body: {
      number: String(numero).replace(/\D/g, ""),
      text: String(texto || "").slice(0, 4000),
      delay: 800 + Math.floor(Math.random() * 1200),
    },
    timeoutMs: 35000,
  });
}

function destinoWhatsapp(valor) {
  const bruto = String(valor || "").trim();
  if (bruto.includes("@g.us")) return bruto;
  return bruto.replace(/\D/g, "");
}

export async function enviarTextoDestino(destino, texto, conta = "honda") {
  const dest = destinoWhatsapp(destino);
  const msg = String(texto || "").slice(0, 4000);
  return evoFetch(`/message/sendText/${nomeInstancia(conta)}`, {
    method: "POST",
    body: {
      number: dest,
      text: msg,
      textMessage: { text: msg },
      linkPreview: true,
      delay: 1000,
    },
  });
}

export async function enviarImagemDestino(destino, urlImagem, caption, conta = "honda", linkProduto = "") {
  const dest = destinoWhatsapp(destino);
  const captionLimpa = String(caption || "🔥").slice(0, 1024);
  const midia = await prepararMidiaImagem(urlImagem, linkProduto);

  const payloads = [];

  // 1. Envio com arquivo real em Base64 (JPEG/PNG verificado — nunca GIF placeholder)
  if (midia?.base64) {
    const mimeReal = midia.mimetype || "image/jpeg";
    const nomeArquivo = midia.fileName || "achadinho.jpg";
    payloads.push({
      number: dest,
      options: { delay: 1000, presence: "composing" },
      mediaMessage: {
        mediatype: "image",
        mimetype: mimeReal,
        caption: captionLimpa,
        media: `data:${mimeReal};base64,${midia.base64}`,
        fileName: nomeArquivo,
      },
    });

    payloads.push({
      number: dest,
      mediatype: "image",
      mimetype: mimeReal,
      caption: captionLimpa,
      media: `data:${mimeReal};base64,${midia.base64}`,
      fileName: nomeArquivo,
      delay: 1000,
    });

    payloads.push({
      number: dest,
      mediatype: "image",
      mimetype: mimeReal,
      caption: captionLimpa,
      media: midia.base64,
      fileName: nomeArquivo,
      delay: 1000,
    });
  }

  // 2. Fallback com URL pública verificada
  const urlFinal = midia?.url || "";
  if (urlFinal) {
    payloads.push({
      number: dest,
      options: { delay: 1000, presence: "composing" },
      mediaMessage: {
        mediatype: "image",
        mimetype: midia?.mimetype || "image/jpeg",
        caption: captionLimpa,
        media: urlFinal,
        fileName: midia?.fileName || "achadinho.jpg",
      },
    });

    payloads.push({
      number: dest,
      mediatype: "image",
      mimetype: midia?.mimetype || "image/jpeg",
      caption: captionLimpa,
      media: urlFinal,
      fileName: midia?.fileName || "achadinho.jpg",
      delay: 1000,
    });
  }

  let ultimo = new Error("imagem recusada");
  for (const body of payloads) {
    try {
      return await evoFetch(`/message/sendMedia/${nomeInstancia(conta)}`, {
        method: "POST",
        body,
      });
    } catch (error) {
      ultimo = error;
    }
  }

  throw ultimo;
}

export async function enviarOfertaGrupo(destino, { texto, imagem, link = "" }, conta = "honda") {
  const msg = String(texto || "").slice(0, 3500);
  const temImgOuLink = String(imagem || "").startsWith("http") || /mercadolivre\.com|meli\.la/i.test(String(link || ""));
  if (!temImgOuLink) {
    await enviarTextoDestino(destino, msg, conta);
    return { foto: false };
  }

  let erroImg = null;
  // 1. Envia a foto real do produto com a legenda completa
  try {
    await enviarImagemDestino(destino, imagem, msg, conta, link);
    return { foto: true };
  } catch (errFoto) {
    erroImg = errFoto;
    console.error("[enviarOfertaGrupo] Erro 1 sendMedia com caption:", errFoto?.message);
  }

  // 2. Se falhar legenda longa, envia a foto real + texto completo em seguida
  try {
    await enviarImagemDestino(destino, imagem, "🔥", conta, link);
    await enviarTextoDestino(destino, msg, conta);
    return { foto: true };
  } catch (errFallback) {
    erroImg = errFallback;
    console.error("[enviarOfertaGrupo] Erro 2 sendMedia simples:", errFallback?.message);
  }

  throw new Error(`Falha ao enviar foto para o WhatsApp: ${erroImg?.message || "erro de mídia na Evolution"}`);
}

function jpegUrlImagem(url) {
  let u = String(url || "")
    .replace(/&amp;/g, "&")
    .replace("http://", "https://")
    .trim()
    .split(" ")[0]
    .split("#")[0];
  if (!/^https:\/\//i.test(u)) return "";
  if (u.includes("mlstatic.com")) {
    u = u.replace(/\.webp(\?.*)?$/i, ".jpg");
    u = u.replace(/-[ISYW]\.jpg/i, "-O.jpg");
  }
  return u.slice(0, 500);
}

function candidatosUrlImagem(urlImagem) {
  const bruto = String(urlImagem || "")
    .replace(/&amp;/g, "&")
    .replace("http://", "https://")
    .trim()
    .split(" ")[0]
    .split("#")[0];
  if (!/^https:\/\//i.test(bruto)) return [];
  const jpg = jpegUrlImagem(bruto);
  const highRes = bruto.includes("mlstatic.com")
    ? bruto
        .replace(/D_Q_NP_2X_/i, "D_NQ_NP_")
        .replace(/-[A-Z]{1,2}\.(webp|jpe?g|png)(\?.*)?$/i, "-O.jpg")
    : "";
  // Testa primeiro as URLs diretas do CDN (nunca passar GIF 404 para conversor externo)
  return [...new Set([jpg, highRes, bruto].filter(Boolean))];
}

function tipoImagem(buf) {
  if (!buf || buf.length < 12) return null;
  // Rejeita explicitamente GIF (47 49 46) — o CDN do Mercado Livre devolve GIF para fotos 404 ("!" cinza)
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return { mimetype: "image/jpeg", fileName: "achadinho.jpg", format: "jpeg" };
  if (buf[0] === 0x89 && buf[1] === 0x50) return { mimetype: "image/png", fileName: "achadinho.png", format: "png" };
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[8] === 0x57 && buf[9] === 0x45) {
    return { mimetype: "image/webp", fileName: "achadinho.webp", format: "webp" };
  }
  return null;
}

async function baixarBufferImagem(url) {
  const uas = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "WhatsApp/2.23.20.0",
  ];
  for (const ua of uas) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        redirect: "follow",
        headers: {
          Accept: "image/jpeg,image/jpg,image/png,image/webp,image/*;q=0.8,*/*;q=0.5",
          Referer: "https://www.mercadolivre.com.br/",
          "User-Agent": ua,
        },
      });
      if (!res.ok) continue;
      const ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (ct.includes("gif")) continue; // Placeholder 404 do ML
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1500 || buf.length > 3_500_000) continue;
      const tipo = tipoImagem(buf);
      if (!tipo) continue;
      if (tipo.format === "webp") {
        // Só converte via wsrv.nl depois de confirmar que é um WebP real (não GIF 404)
        const semProto = url.replace(/^https?:\/\//i, "");
        const convUrl = `https://wsrv.nl/?url=${encodeURIComponent(semProto)}&output=jpg&q=85`;
        const convRes = await fetch(convUrl, { cache: "no-store" });
        if (convRes.ok) {
          const convBuf = Buffer.from(await convRes.arrayBuffer());
          const convTipo = tipoImagem(convBuf);
          if (convTipo && (convTipo.format === "jpeg" || convTipo.format === "png")) {
            return { mimetype: convTipo.mimetype, fileName: convTipo.fileName, base64: convBuf.toString("base64"), url: convUrl };
          }
        }
        continue;
      }
      return { mimetype: tipo.mimetype, fileName: tipo.fileName, base64: buf.toString("base64"), url };
    } catch {
      // próximo UA
    }
  }
  return null;
}

async function extrairOgImagemFallback(linkProduto) {
  const alvo = String(linkProduto || "").trim();
  if (!/^https?:\/\//i.test(alvo)) return "";
  const uas = [
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "WhatsApp/2.23.20.0",
  ];
  for (const ua of uas) {
    try {
      const res = await fetch(alvo, {
        cache: "no-store",
        redirect: "follow",
        headers: {
          "User-Agent": ua,
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "pt-BR,pt;q=0.9",
        },
      });
      if (!res.ok) continue;
      const html = await res.text();
      const ogImg =
        html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
        html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1] ||
        "";
      if (ogImg && ogImg.includes("mlstatic.com") && !ogImg.includes("frontend-assets")) {
        return ogImg.replace(/&amp;/g, "&");
      }
    } catch {
      // tenta próximo UA
    }
  }
  return "";
}

async function prepararMidiaImagem(urlImagem, linkProduto = "") {
  const urls = candidatosUrlImagem(urlImagem);
  for (const alvo of urls) {
    const baixada = await baixarBufferImagem(alvo);
    if (baixada) return baixada;
  }

  // Se a URL informada falhou ou era placeholder GIF 404, busca a og:image real direto da página do produto
  if (linkProduto) {
    const ogUrl = await extrairOgImagemFallback(linkProduto);
    if (ogUrl) {
      for (const alvo of candidatosUrlImagem(ogUrl)) {
        const baixada = await baixarBufferImagem(alvo);
        if (baixada) return baixada;
      }
    }
  }

  throw new Error("Não foi possível baixar a foto real do produto (imagem indisponível ou bloqueada).");
}

export async function listarGruposWhatsapp(conta = "honda") {
  return evoFetch(`/group/fetchAllGroups/${nomeInstancia(conta)}?getParticipants=false`);
}

export async function buscarMensagens(numero, limite = 40, conta = "honda") {
  const remoteJid = `${String(numero).replace(/\D/g, "")}@s.whatsapp.net`;
  return evoFetch(`/chat/findMessages/${nomeInstancia(conta)}`, {
    method: "POST",
    body: {
      where: { key: { remoteJid } },
      limit: Math.min(Math.max(Number(limite) || 40, 1), 100),
    },
  });
}

export async function configurarWebhook(url, conta = "honda") {
  return evoFetch(`/webhook/set/${nomeInstancia(conta)}`, {
    method: "POST",
    body: {
      webhook: {
        enabled: true,
        url,
        webhookByEvents: false,
        webhookBase64: false,
        events: [
          "MESSAGES_UPSERT",
          "CONNECTION_UPDATE",
          "QRCODE_UPDATED",
        ],
      },
    },
  });
}

export function extrairTextoMensagem(msg) {
  const m = msg?.message || msg || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.listResponseMessage?.title ||
    ""
  );
}

export function normalizarMensagensEvolution(payload, meuNumero = "5511947539917") {
  const lista =
    (Array.isArray(payload?.messages?.records) && payload.messages.records) ||
    (Array.isArray(payload?.messages) && payload.messages) ||
    (Array.isArray(payload?.records) && payload.records) ||
    (Array.isArray(payload?.data?.messages?.records) && payload.data.messages.records) ||
    (Array.isArray(payload?.data?.messages) && payload.data.messages) ||
    (Array.isArray(payload) ? payload : []);

  return lista
    .map((item) => {
      const key = item.key || item.message?.key || {};
      const fromMe = Boolean(key.fromMe);
      const texto = extrairTextoMensagem(item.message || item);
      const tsRaw = item.messageTimestamp || item.timestamp || 0;
      const tsNum = Number(tsRaw);
      const ts = String(tsRaw).length > 10 ? tsNum : tsNum * 1000;
      return {
        id: key.id || item.id || `${ts}-${fromMe ? "out" : "in"}`,
        fromMe,
        texto: String(texto || "").trim(),
        timestamp: ts || Date.now(),
        status: fromMe ? "enviada" : "recebida",
        remoteJid: key.remoteJid || "",
        numeroLoja: meuNumero,
      };
    })
    .filter((m) => m.texto)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function numeroDoRemoteJid(remoteJid = "") {
  const base = String(remoteJid || "").split("@")[0] || "";
  return base.replace(/\D/g, "");
}
