import { FieldValue } from "firebase-admin/firestore";
import { adminPronto, getAdminDb } from "./firebaseAdmin";
import { evolutionConfigurado, enviarOfertaGrupo } from "./evolution";
import { buscarProdutosAfiliados, encurtarLinkAfiliado, TOTAL_LOTES_ML } from "./produtosAfiliados";
import { montarTextoOferta } from "./textoAchadinho";
import { validarWhatsapp } from "./security";
import { ritmoAuto } from "./ritmoAfiliados";

const DOC = "geral";

function clamp(n, min, max, padrao) {
  const v = Number(n);
  if (!Number.isFinite(v)) return padrao;
  return Math.min(max, Math.max(min, Math.round(v)));
}

export function relogioBrasil(date = new Date()) {
  const hora = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date),
  );
  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return { hora, dia, ms: date.getTime() };
}

function destinosDoGrupo(grupo) {
  if (grupo?.tipo === "lista") {
    return (Array.isArray(grupo.pessoas) ? grupo.pessoas : [])
      .map((n) => validarWhatsapp(n))
      .filter(Boolean)
      .slice(0, 20);
  }
  const jid = String(grupo?.jid || "").trim();
  return jid.includes("@g.us") ? [jid] : [];
}

async function postarNoGrupo(grupo, produto, gancho, conta = "afiliados") {
  const destinos = destinosDoGrupo(grupo);
  if (!destinos.length) throw new Error("grupo sem destino");
  const link = String(produto?.link || "");
  const linkCurto = link ? await encurtarLinkAfiliado(link) : "";
  const texto = montarTextoOferta({ ...produto, linkCurto }, gancho, produto?.cupom || "");
  const imagem = String(produto?.imagem || "");
  for (const destino of destinos.slice(0, 1)) {
    await enviarOfertaGrupo(destino, { texto, imagem, link }, conta);
  }
}

export async function rodarTickRoboAfiliados() {
  if (!adminPronto()) {
    return { ok: false, pulou: "sem-admin", detalhe: "Falta FIREBASE_SERVICE_ACCOUNT_JSON na Vercel." };
  }
  if (!evolutionConfigurado()) {
    return { ok: false, pulou: "sem-evolution", detalhe: "Evolution desligada." };
  }

  const db = getAdminDb();
  const ref = db.collection("afiliados_config").doc(DOC);
  const snap = await ref.get();
  const cfg = snap.data() || {};

  if (!cfg.autoAtivo) {
    return { ok: true, pulou: "desligado" };
  }

  const agora = relogioBrasil();
  const horaIni = clamp(cfg.autoHoraIni, 7, 12, 8);
  const horaFim = clamp(cfg.autoHoraFim, 18, 23, 22);
  const ritmo = ritmoAuto(cfg.autoRitmo);
  const salvo = Number(cfg.autoMaxDia);
  const maxMsgs = salvo >= 20 ? clamp(salvo, 20, ritmo.maxMsgs, ritmo.maxMsgs) : ritmo.maxMsgs;
  if (agora.hora < horaIni || agora.hora >= horaFim) {
    const msg = `Pausado: fora do horário (${horaIni}h–${horaFim}h)`;
    if (cfg.autoStatus !== msg) await ref.set({ autoStatus: msg }, { merge: true });
    return { ok: true, pulou: "fora-horario" };
  }

  const mesmoDia = cfg.autoDia === agora.dia;
  const msgsDia = mesmoDia ? Number(cfg.autoMsgsDia || 0) : 0;
  const produtosDia = mesmoDia ? Number(cfg.autoProdutosDia || 0) : 0;

  if (msgsDia >= maxMsgs || produtosDia >= ritmo.maxProdutos) {
    const msg = `Limite do dia: ${produtosDia} achadinhos, ${msgsDia} envios.`;
    if (cfg.autoStatus !== msg || cfg.autoDia !== agora.dia) {
      await ref.set({ autoStatus: msg, autoDia: agora.dia }, { merge: true });
    }
    return { ok: true, pulou: "limite-dia" };
  }

  const lastAt = Number(cfg.autoLastAt || 0);
  const jitter = Number(cfg.autoNextJitter || 0);
  if (Date.now() < lastAt + ritmo.minEnvioMs + jitter) {
    return { ok: true, pulou: "espera" };
  }

  let fila = Array.isArray(cfg.autoFila) ? cfg.autoFila.filter((g) => g && (g.jid || g.pessoas)) : [];
  let produto = cfg.autoProduto && cfg.autoProduto.link ? cfg.autoProduto : null;
  let novosProdutos = produtosDia;

  if (!fila.length || !produto) {
    const intervaloMs = clamp(cfg.autoIntervaloMin, 5, 90, ritmo.intervaloProdutoMin) * 60 * 1000;
    if (Date.now() < Number(cfg.autoLastProdutoAt || 0) + intervaloMs) {
      return { ok: true, pulou: "espera-produto" };
    }

    const cacheGrupos = Array.isArray(cfg.autoGrupos) ? cfg.autoGrupos : [];
    const cacheNovo = Date.now() - Number(cfg.autoGruposEm || 0) < 6 * 60 * 60 * 1000;
    let grupos = cacheNovo ? cacheGrupos.filter((g) => g?.ativo !== false).slice(0, ritmo.maxGrupos) : [];
    if (!grupos.length) {
      const gruposSnap = await db.collection("afiliados_grupos").limit(40).get();
      grupos = gruposSnap.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((g) => g.ativo !== false)
        .slice(0, ritmo.maxGrupos);
      await ref.set(
        {
          autoGrupos: grupos.map((g) => ({
            id: g.id,
            nome: g.nome,
            tipo: g.tipo,
            jid: g.jid || "",
            pessoas: Array.isArray(g.pessoas) ? g.pessoas.slice(0, 20) : [],
            ativo: true,
          })),
          autoGruposEm: Date.now(),
        },
        { merge: true },
      );
    }
    if (!grupos.length) {
      if (cfg.autoStatus !== "Ligado, mas não há grupo ativo.") {
        await ref.set({ autoStatus: "Ligado, mas não há grupo ativo." }, { merge: true });
      }
      return { ok: true, pulou: "sem-grupo" };
    }

    const historicoMap = (cfg.autoPostadosMap && typeof cfg.autoPostadosMap === "object")
      ? { ...cfg.autoPostadosMap }
      : {};
    // Retrocompatibilidade com array antigo autoPostados
    if (Array.isArray(cfg.autoPostados)) {
      for (const idAntigo of cfg.autoPostados) {
        if (idAntigo && !historicoMap[idAntigo]) {
          historicoMap[idAntigo] = { preco: 0, desconto: 0, ts: Date.now() - 2 * 60 * 60 * 1000 };
        }
      }
    }

    const agoraMs = Date.now();
    const QUATRO_HORAS = 4 * 60 * 60 * 1000;
    const VINTE_QUATRO_HORAS = 24 * 60 * 60 * 1000;
    const loteInicial = Number(cfg.autoLote || 0) % TOTAL_LOTES_ML;
    let loteUsado = loteInicial;
    let candidatoRepost = null;

    // Varre os lotes rotacionando para sempre pegar produtos INÉDITOS diferentes o dia inteiro
    for (let tent = 0; tent < TOTAL_LOTES_ML; tent += 1) {
      loteUsado = (loteInicial + tent) % TOTAL_LOTES_ML;
      const busca = await buscarProdutosAfiliados({
        robo: true,
        origem: "mercadolivre",
        soPromo: true,
        lote: loteUsado,
        meliTag: cfg.meliAffiliateId || "",
        meliWord: cfg.meliAffiliateWord || "",
      });
      const lista = Array.isArray(busca.produtos) ? busca.produtos : [];

      // 1ª prioridade: produto inédito (não postado nas últimas 24h)
      const inedito =
        lista.find((p) => {
          if (!p.link || !p.imagem) return false;
          const reg = historicoMap[p.id];
          return !reg || agoraMs - Number(reg.ts || 0) >= VINTE_QUATRO_HORAS;
        }) || null;

      if (inedito) {
        produto = inedito;
        break;
      }

      // 2ª prioridade (guarda caso TODOS os lotes já tenham sido postados):
      // só permite repostar se passou >= 4h E for oferta muito boa (>=35% OFF ou preço caiu >=10%)
      if (!candidatoRepost) {
        candidatoRepost = lista.find((p) => {
          if (!p.link || !p.imagem) return false;
          const reg = historicoMap[p.id];
          if (!reg || agoraMs - Number(reg.ts || 0) < QUATRO_HORAS) return false;
          const caiuPreco = p.preco > 0 && reg.preco > 0 && p.preco <= reg.preco * 0.9;
          const ofertaBoa = Number(p.desconto || 0) >= 35 || caiuPreco;
          return ofertaBoa;
        }) || null;
      }
    }

    if (!produto && candidatoRepost) {
      produto = candidatoRepost;
    }

    if (!produto) {
      const msg = "Aguardando novas ofertas no Mercado Livre (sem repetir produtos normais).";
      await ref.set({ autoStatus: msg, autoLote: (loteInicial + 1) % TOTAL_LOTES_ML }, { merge: true });
      return { ok: true, pulou: "sem-oferta" };
    }

    await ref.set({ autoLote: (loteUsado + 1) % TOTAL_LOTES_ML }, { merge: true });

    fila = grupos.map((g) => ({
      id: g.id,
      nome: g.nome,
      tipo: g.tipo,
      jid: g.jid || "",
      pessoas: Array.isArray(g.pessoas) ? g.pessoas : [],
    }));
    novosProdutos += 1;
  }

  const grupo = fila[0];
  const resto = fila.slice(1);

  const contaAtiva = cfg.autoConta || "afiliados";
  try {
    await postarNoGrupo(grupo, produto, cfg.autoGancho || "🔥 ACHADINHO", contaAtiva);
  } catch (error) {
    await ref.set(
      {
        autoLastAt: Date.now(),
        autoNextJitter: Math.floor(Math.random() * ritmo.jitterMaxMs),
        autoStatus: `Falha em ${grupo?.nome || "grupo"}: ${error.message || "erro"}`,
        autoDia: agora.dia,
        autoMsgsDia: msgsDia,
        autoProdutosDia: novosProdutos,
      },
      { merge: true },
    );
    return { ok: false, pulou: "falha-envio", detalhe: error.message };
  }

  const postados = [...(Array.isArray(cfg.autoPostados) ? cfg.autoPostados : []), produto.id]
    .filter(Boolean)
    .slice(-400);
  const novoMapa = (cfg.autoPostadosMap && typeof cfg.autoPostadosMap === "object")
    ? { ...cfg.autoPostadosMap }
    : {};
  novoMapa[produto.id] = {
    preco: Number(produto.preco || 0),
    desconto: Number(produto.desconto || 0),
    ts: Date.now(),
  };
  // Mantém apenas registros das últimas 48h (limite 400 chaves)
  const limite48h = Date.now() - 48 * 60 * 60 * 1000;
  const chavesRecentes = Object.entries(novoMapa)
    .filter(([, v]) => Number(v?.ts || 0) >= limite48h)
    .sort((a, b) => Number(b[1]?.ts || 0) - Number(a[1]?.ts || 0))
    .slice(0, 400);
  const autoPostadosMap = Object.fromEntries(chavesRecentes);
  const acabouRodada = resto.length === 0;

  await ref.set(
    {
      autoFila: resto,
      autoProduto: acabouRodada ? null : produto,
      autoPostados: postados,
      autoPostadosMap,
      autoLastAt: Date.now(),
      autoLastProdutoAt: acabouRodada ? Date.now() : Number(cfg.autoLastProdutoAt || Date.now()),
      autoNextJitter: Math.floor(Math.random() * ritmo.jitterMaxMs),
      autoMsgsDia: msgsDia + 1,
      autoProdutosDia: novosProdutos,
      autoDia: agora.dia,
      autoLastTitulo: String(produto.titulo || "").slice(0, 120),
      autoLastGrupo: String(grupo.nome || "").slice(0, 80),
      autoStatus: acabouRodada
        ? `Terminei a rodada: ${String(produto.titulo || "").slice(0, 60)}`
        : `Postei em ${grupo.nome}. Faltam ${resto.length} grupo(s).`,
      autoUpdatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return {
    ok: true,
    enviou: true,
    grupo: grupo.nome,
    produto: produto.titulo,
    faltam: resto.length,
  };
}
