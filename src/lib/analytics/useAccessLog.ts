"use client";

import { useCallback, useContext, useEffect } from "react";
import {
  type AccessLogContextValue,
  AccessLogReactContext,
} from "./AccessLogProvider";
import type {
  AccessLogContext,
  AccessLogEventId,
  AccessLogPayload,
  TrackArgs,
} from "./types";

const NOOP_CONTEXT: AccessLogContextValue = {
  track: () => {},
  updateContext: () => {},
};

/**
 * Container 層から型安全にアクセスログを記録するための共通フック
 */
export const useAccessLog = () => {
  const ctx = useContext(AccessLogReactContext) ?? NOOP_CONTEXT;

  const track = useCallback(
    <T extends AccessLogEventId>(id: T, ...args: TrackArgs<T>) => {
      ctx.track(id, ...args);
    },
    [ctx],
  );

  /**
   * 既存のイベントハンドラをラップし、実行時にアクセスログを送信するヘルパー
   */
  const wrapClick = useCallback(
    <T extends AccessLogEventId, A extends unknown[], R>(
      id: T,
      payloadOrGetter:
        | AccessLogPayload<T>
        | ((...args: A) => AccessLogPayload<T>),
      handler?: (...args: A) => R,
    ) => {
      return (...args: A): R | undefined => {
        const payload =
          typeof payloadOrGetter === "function"
            ? (payloadOrGetter as (...a: A) => AccessLogPayload<T>)(...args)
            : payloadOrGetter;

        ctx.track(id, ...([payload] as unknown as TrackArgs<T>));

        return handler?.(...args);
      };
    },
    [ctx],
  );

  return {
    track,
    wrapClick,
    updateContext: ctx.updateContext,
  };
};

/**
 * 共通コンテキスト（sheetId や locale 等）をアクセスログ基盤へ同期するフック
 */
export const useSyncAccessLogContext = (partial: Partial<AccessLogContext>) => {
  const { updateContext } = useAccessLog();
  const { sheetId, locale, path } = partial;

  useEffect(() => {
    const next: Partial<AccessLogContext> = {};
    if (sheetId !== undefined) next.sheetId = sheetId;
    if (locale !== undefined) next.locale = locale;
    if (path !== undefined) next.path = path;
    if (Object.keys(next).length > 0) {
      updateContext(next);
    }
  }, [sheetId, locale, path, updateContext]);
};
