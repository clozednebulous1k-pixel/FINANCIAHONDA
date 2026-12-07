import { NextResponse } from "next/server";
import {
  evolutionConfigurado,
  listarInstanciasNormalizadas,
} from "../../../../lib/evolution";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!evolutionConfigurado()) {
    return NextResponse.json(
      { ok: false, error: "Evolution não configurada", instancias: [] },
      { status: 503 },
    );
  }
  try {
    const instancias = await listarInstanciasNormalizadas();
    return NextResponse.json({ ok: true, instancias });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "Falha ao listar instâncias", instancias: [] },
      { status: error.status || 500 },
    );
  }
}
