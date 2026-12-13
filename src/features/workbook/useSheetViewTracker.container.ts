import { useCurrentLocale } from "@/i18n/context";
import { useSyncAccessLogContext } from "@/lib/analytics/useAccessLog";

type UseSheetViewTrackerParams = {
  activeSheetId: string | null;
};

/**
 * アクティブシート・ロケールの変化を監視し、
 * アクセスログ共通コンテキスト（sheetId / locale）の同期を行うコンテナフック。
 */
export const useSheetViewTracker = ({
  activeSheetId,
}: UseSheetViewTrackerParams) => {
  const { locale } = useCurrentLocale();

  useSyncAccessLogContext({
    sheetId: activeSheetId,
    locale,
  });
};
