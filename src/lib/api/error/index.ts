import { type NextRequest, NextResponse } from "next/server";
import { HTTP_STATUS } from "@/lib/error/codes";
import { ApiError, ExpectedError } from "@/lib/error/errors";
import { createLogger } from "@/lib/logger";

const logger = createLogger("API:Error");

type RouteHandler<TContext = unknown> = (
  req: NextRequest,
  context: TContext,
) => Promise<NextResponse> | NextResponse;

/**
 * Next.js Route Handler (BFF API) 専用の共通エラーハンドリングラッパー関数です。
 * ExpectedError / ApiError / 想定外エラーのログレベルとレスポンス (NextResponse) の一貫性を保証します。
 */
export function handleError<TContext = unknown>(
  handler: RouteHandler<TContext>,
) {
  return async (req: NextRequest, context: TContext) => {
    try {
      return await handler(req, context);
    } catch (error) {
      if (error instanceof ExpectedError) {
        logger.warn("BFF API Expected Error:", {
          code: error.code,
          status: error.status,
          message: error.message,
        });
        return NextResponse.json(
          { error: error.message, code: error.code },
          { status: error.status },
        );
      }

      if (error instanceof ApiError) {
        const isClientError =
          error.status >= HTTP_STATUS.BAD_REQUEST &&
          error.status < HTTP_STATUS.INTERNAL_SERVER_ERROR;
        if (isClientError) {
          logger.warn("BFF API Client Error:", error);
        } else {
          logger.error("BFF API Upstream Error:", error);
        }
        return NextResponse.json(
          { error: error.message },
          { status: error.status },
        );
      }

      logger.error("BFF API Error:", error);

      const message =
        error instanceof Error ? error.message : "Internal Server Error";
      return NextResponse.json(
        { error: message },
        { status: HTTP_STATUS.INTERNAL_SERVER_ERROR },
      );
    }
  };
}
