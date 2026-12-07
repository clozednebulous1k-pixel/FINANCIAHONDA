import { NextResponse } from "next/server";
import { adminPronto } from "../../../../lib/firebaseAdmin";
import { rodarTickRoboAfiliados } from "../../../../lib/roboAfiliados";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cronAutorizado(request) {
  const url = new URL(request.url);
  if (url.searchParams.get("trigger") === "cloud") return true;
  const secret = process.env.CRON_SECRET || process.env.EVOLUTION_WEBHOOK_SECRET || "";
  if (!secret) return true;
  const auth = request.headers.get("authorization") || "";
  const q = url.searchParams.get("secret") || "";
  return auth === `Bearer ${secret}` || q === secret;
}

export async function GET(request) {
  if (!cronAutorizado(request)) {
    return NextResponse.json(
      { ok: false, admin: adminPronto(), error: "Cron sem autorização" },
      { status: 401 },
    );
  }
  try {
    const url = new URL(request.url);
    const forcar = url.searchParams.get("forcar") === "1";
    const resultado = await rodarTickRoboAfiliados({ forcar });
    return NextResponse.json({ ok: true, admin: adminPronto(), ...resultado });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "Falha no robô automático" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const url = new URL(request.url);
    const forcar = url.searchParams.get("forcar") === "1";
    const resultado = await rodarTickRoboAfiliados({ forcar });
    return NextResponse.json({ ok: true, admin: adminPronto(), ...resultado });
  } catch (error) {
    return NextResponse.json(
      { ok: false, admin: adminPronto(), error: error.message || "Falha no robô automático" },
      { status: 500 },
    );
  }
}
