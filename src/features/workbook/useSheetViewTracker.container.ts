import { useEffect, useRef } from "react";
import { useCurrentLocale } from "@/i18n/context";
import {
  useAccessLog,
  useSyncAccessLogContext,
} from "@/lib/analytics/useAccessLog";
import type { ViewMode } from "./stores/types";

type UseSheetViewTrackerParams = {
  activeSheetId: string | null;
  viewMode: ViewMode;
};

/**
 * アクティブシート・表示モードの変化を監視し、シート View ログの送信と
 * アクセスログ共通コンテキスト（sheetId / locale）の同期を行うコンテナフック。
 */
export const useSheetViewTracker = ({
  activeSheetId,
  viewMode,
}: UseSheetViewTrackerParams) => {
  const { locale } = useCurrentLocale();
  const { track } = useAccessLog();
  // 開発時の React StrictMode による二重送信を抑止するため、直前に送信したシートキーを保持
  const lastTrackedKeyRef = useRef<string | null>(null);

  useSyncAccessLogContext({
    sheetId: activeSheetId,
    locale,
  });

  useEffect(() => {
    if (!activeSheetId) {
      return;
    }

    const key = `${activeSheetId}:${viewMode}`;
    // 開発時の React StrictMode（マウント→アンマウント→再マウント）による二重送信を抑止
    if (
      process.env.NODE_ENV === "development" &&
      lastTrackedKeyRef.current === key
    ) {
      return;
    }
    lastTrackedKeyRef.current = key;

    track("workbook/sheet/view", {
      sheetId: activeSheetId,
      viewMode,
    });
  }, [activeSheetId, viewMode, track]);
};
