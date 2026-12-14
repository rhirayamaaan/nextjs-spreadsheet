import { createLogger } from "@/lib/logger";
import { classifyError, isExpectedError } from "./errors";

const logger = createLogger("ErrorReporter");

/**
 * アプリケーション全体のエラーレポーティング統一窓口。
 * - ExpectedError（および 4xx ApiError）は外部監視へ送信せず warn ログにとどめる
 * - 想定外エラー（5xx / ネットワーク断 / バグ等）は error ログ + 将来の外部監視（Datadog 等）へ送信する
 */
export const reportError = (
  error: unknown,
  context?: Record<string, unknown>,
): void => {
  const classified = classifyError(error);

  if (isExpectedError(error)) {
    logger.warn("Expected error occurred:", {
      code: classified.code,
      category: classified.category,
      status: classified.status,
      message: classified.message,
      ...context,
    });
    return;
  }

  logger.error("Unexpected error occurred:", error, {
    category: classified.category,
    status: classified.status,
    ...context,
  });

  // 将来 Datadog RUM 等を導入する際はここに接続する:
  // datadogRum.addError(error, { ...context, category: classified.category });
};
