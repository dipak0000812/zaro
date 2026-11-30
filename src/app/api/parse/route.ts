import { NextResponse } from "next/server";
import { z } from "zod";
import { parseUtterance } from "../../../server/parse";
import { makeLlm } from "../../../server/llm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BodySchema = z.object({
  transcript: z.string().min(1).max(500),
  merchantId: z.string().min(1).max(64),
  customers: z
    .array(
      z.object({
        id: z.string().max(64),
        name: z.string().max(80),
        aliases: z.array(z.string().max(80)).max(12),
        phone: z.string().max(20),
        balance: z.number(),
        reminder: z.object({ scheduled: z.boolean(), cancelled_reason: z.literal("paid").optional() }),
      }),
    )
    .min(1)
    .max(50),
});

export async function POST(req: Request) {
  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const llm = makeLlm({
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GROQ_MODEL: process.env.GROQ_MODEL,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
  });
  const t0 = performance.now();
  const result = await parseUtterance(body.transcript, { merchantId: body.merchantId, customers: body.customers }, llm);
  return NextResponse.json({ ...result, server_ms: Math.round(performance.now() - t0) });
}
