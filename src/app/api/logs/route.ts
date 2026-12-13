import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthUser } from "@/lib/api/helpers/auth";
import { createLogger } from "@/lib/logger";

const serverAccessLogger = createLogger("AccessLog:Server");

const accessLogBodySchema = z.object({
  id: z.string().min(1),
  payload: z.unknown().optional(),
  context: z
    .object({
      path: z.string().optional(),
      sheetId: z.string().nullable().optional(),
      locale: z.string().optional(),
    })
    .optional(),
  timestamp: z.string().optional(),
});

/**
 * クライアントからのアクセスログを受信する BFF エンドポイント
 * Auth0 セッションからユーザー情報を補完して構造化ログとして記録します。
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();
    const parsed = accessLogBodySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid access log payload" },
        { status: 400 },
      );
    }

    const user = await getAuthUser().catch(() => null);

    const record = {
      ...parsed.data,
      userId: user?.sub ?? null,
      receivedAt: new Date().toISOString(),
      userAgent: req.headers.get("user-agent") ?? undefined,
    };

    // NOTE: バックエンド API へ転送する場合はここで BACKEND_API_URL へ中継する
    serverAccessLogger.info(record);

    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json(
      { error: "Failed to process access log" },
      { status: 500 },
    );
  }
}
