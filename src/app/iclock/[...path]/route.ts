import type { NextRequest } from "next/server";
import { listed, parseAttlog } from "@/lib/terminal";
import { createAdminClient } from "@/lib/supabase/admin";

// The face terminal's ADMS push (ATT-2, ATT-11). It has no sign-in, so only a
// serial number in TERMINAL_SERIALS, sent from an address in TERMINAL_IPS (the
// office's public IP), is answered. The serial alone is printed on the device. The secret-key client
// writes through record_terminal_punches, which only the server may run.

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain" } });

function allowedSerial(request: NextRequest) {
  const sn = request.nextUrl.searchParams.get("SN");
  // Vercel sets x-real-ip to the caller's address and overwrites any sent value.
  const ip = request.headers.get("x-real-ip");
  return listed(sn, process.env.TERMINAL_SERIALS) && listed(ip, process.env.TERMINAL_IPS) ? sn : null;
}

export async function GET(request: NextRequest, ctx: RouteContext<"/iclock/[...path]">) {
  const sn = allowedSerial(request);
  if (!sn) return text("Unknown terminal", 403);
  const [action] = (await ctx.params).path;

  // First contact: the terminal asks for its options. Send every new punch
  // right away (Realtime), and ask again for anything it hasn't sent yet.
  if (action === "cdata") {
    return text(
      [
        `GET OPTION FROM: ${sn}`,
        "ATTLOGStamp=None",
        "OPERLOGStamp=9999",
        "ATTPHOTOStamp=None",
        "ErrorDelay=30",
        "Delay=10",
        "TransTimes=00:00;14:05",
        "TransInterval=1",
        "TransFlag=TransData AttLog",
        "TimeZone=8",
        "Realtime=1",
        "Encrypt=None",
      ].join("\n"),
    );
  }
  // getrequest and ping: no commands for the terminal.
  return text("OK");
}

export async function POST(request: NextRequest, ctx: RouteContext<"/iclock/[...path]">) {
  const sn = allowedSerial(request);
  if (!sn) return text("Unknown terminal", 403);
  const [action] = (await ctx.params).path;
  const body = await request.text();

  // Only attendance logs are kept. User, photo and operation logs are answered
  // OK so the terminal stops resending them.
  if (action !== "cdata" || request.nextUrl.searchParams.get("table") !== "ATTLOG") return text("OK");

  const punches = parseAttlog(body).map(({ pin, ...rest }) => ({ terminal_id: pin, ...rest }));
  if (punches.length === 0) return text("OK: 0");

  const { error } = await createAdminClient().rpc("record_terminal_punches", {
    p_device_sn: sn,
    p_punches: punches,
  });
  // An error answer makes the terminal keep the punches and send them again later.
  if (error) {
    console.error("[terminal] Couldn't save punches:", error.message);
    return text("Error", 500);
  }
  return text(`OK: ${punches.length}`);
}
