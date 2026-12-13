import { createLogger } from "@/lib/logger";
import type { AccessLogEntry, LogTransport } from "./types";

const accessLogger = createLogger("AccessLog");

/**
 * 開発環境向けコンソール出力 Transport
 */
export const consoleTransport: LogTransport = {
  send: (entry: AccessLogEntry) => {
    accessLogger.info(entry.id, {
      payload: entry.payload,
      context: entry.context,
      timestamp: entry.timestamp,
    });
  },
};

/**
 * BFF (/api/logs) へ送信する Transport
 * ページ離脱時の取りこぼしを防ぐため sendBeacon を優先し、
 * 利用不可の場合は keepalive 付き fetch にフォールバックする。
 */
export const createApiTransport = (endpoint = "/api/logs"): LogTransport => ({
  send: (entry: AccessLogEntry) => {
    if (typeof window === "undefined") {
      return;
    }

    const body = JSON.stringify(entry);

    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const blob = new Blob([body], { type: "application/json" });
      const queued = navigator.sendBeacon(endpoint, blob);
      if (queued) {
        return;
      }
    }

    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // アクセスログ送信失敗でユーザー操作を阻害しない
    });
  },
});

/**
 * 複数の Transport へ並列ディスパッチする合成 Transport
 */
export const createCompositeTransport = (
  transports: LogTransport[],
): LogTransport => ({
  send: (entry: AccessLogEntry) => {
    for (const transport of transports) {
      try {
        void transport.send(entry);
      } catch {
        // 個別 Transport のエラーは握りつぶして他の Transport を止めない
      }
    }
  },
});

export const createDefaultTransport = (): LogTransport => {
  const apiTransport = createApiTransport();
  if (process.env.NODE_ENV !== "production") {
    return createCompositeTransport([consoleTransport, apiTransport]);
  }
  return apiTransport;
};
