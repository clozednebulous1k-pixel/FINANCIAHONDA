import { NextResponse } from "next/server";
import {
  configurarWebhook,
  contaWhatsapp,
  estadoConexao,
  evolutionConfigurado,
  garantirInstancia,
  healthCheck,
  listarInstanciasNormalizadas,
  obterQr,
} from "../../../../lib/evolution";

export const dynamic = "force-dynamic";

const WEBHOOK_URL =
  process.env.EVOLUTION_WEBHOOK_URL ||
  "https://financiamentodaminhahonda.vercel.app/api/whatsapp/webhook";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const raw = String(searchParams.get("conta") || "").trim();
  const somenteEstado = searchParams.get("somenteEstado") === "1";
  const conta = raw && /^[a-zA-Z0-9_-]{2,64}$/.test(raw) ? raw : "honda";
  const cfg = contaWhatsapp(conta);

  if (!evolutionConfigurado()) {
    return NextResponse.json(
      { ok: false, error: "Evolution não configurada (.env.local)", conta },
      { status: 503 },
    );
  }

  if (somenteEstado) {
    try {
      const estado = await estadoConexao(conta);
      const state = String(
        estado?.instance?.state ||
        estado?.state ||
        estado?.instance?.status ||
        estado?.status ||
        estado?.connectionStatus ||
        "close",
      ).toLowerCase();
      const connected = state === "open" || state === "connected";
      return NextResponse.json({
        ok: true,
        online: true,
        conta,
        instance: cfg.instance,
        connected,
        state,
        numero: cfg.numero,
        numeroFormatado: cfg.formato,
        titulo: cfg.titulo,
      });
    } catch (error) {
      // Fallback: confere em fetchInstances antes de assumir desconectado
      try {
        const todas = await listarInstanciasNormalizadas();
        const achou = todas.find((i) => i.instanceName === cfg.instance || i.instanceName === conta);
        if (achou) {
          return NextResponse.json({
            ok: true,
            online: true,
            conta,
            instance: achou.instanceName,
            connected: achou.connected,
            state: achou.state,
            numero: achou.ownerDigits || cfg.numero,
            numeroFormatado: achou.numeroFormatado || cfg.formato,
            profileName: achou.profileName,
            titulo: cfg.titulo,
          });
        }
      } catch {
        // segue para tratamento abaixo
      }
      if (error.status === 404 || /not found|não encontrada/i.test(String(error.message || ""))) {
        return NextResponse.json({
          ok: true,
          online: true,
          conta,
          instance: cfg.instance,
          connected: false,
          state: "close",
          numero: cfg.numero,
          numeroFormatado: cfg.formato,
          titulo: cfg.titulo,
        });
      }
      return NextResponse.json(
        {
          ok: false,
          online: true,
          conta,
          instance: cfg.instance,
          error: error.message || "Falha ao checar estado",
        },
        { status: 502 },
      );
    }
  }

  const online = await healthCheck();
  if (!online) {
    return NextResponse.json(
      {
        ok: false,
        online: false,
        conta,
        instance: cfg.instance,
        numero: cfg.numero,
        numeroFormatado: cfg.formato,
        titulo: cfg.titulo,
        error: "Evolution offline. Suba o Docker em /evolution",
      },
      { status: 503 },
    );
  }

  try {
    await garantirInstancia(conta);
    const qr = await obterQr(conta);
    let webhook = null;
    if (qr.connected && conta === "honda") {
      try {
        webhook = await configurarWebhook(WEBHOOK_URL, conta);
      } catch (error) {
        webhook = { error: error.message || "Falha ao setar webhook" };
      }
    }
    return NextResponse.json({
      ok: true,
      online: true,
      conta,
      instance: cfg.instance,
      connected: Boolean(qr.connected),
      state: qr.state,
      qrcode: qr.qrcode,
      numero: cfg.numero,
      numeroFormatado: cfg.formato,
      titulo: cfg.titulo,
      webhookUrl: conta === "honda" ? WEBHOOK_URL : null,
      webhook,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        online: true,
        conta,
        instance: cfg.instance,
        numero: cfg.numero,
        numeroFormatado: cfg.formato,
        titulo: cfg.titulo,
        error: error.message || "Falha ao obter status",
      },
      { status: 500 },
    );
  }
}
