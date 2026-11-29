import { NextResponse } from "next/server";
import {
  DeviceAuthError,
  extractDeviceToken,
  ingestSensorReading,
  PayloadError
} from "@/lib/ingest";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload harus berupa JSON yang valid." },
      { status: 400 }
    );
  }

  const deviceToken = extractDeviceToken(request.headers);

  try {
    await ingestSensorReading(payload, deviceToken);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof PayloadError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof DeviceAuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Bacaan sensor gagal disimpan." },
      { status: 500 }
    );
  }
}
