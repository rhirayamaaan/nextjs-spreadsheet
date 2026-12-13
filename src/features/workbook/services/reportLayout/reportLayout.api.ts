import { apiClient } from "@/lib/query";
import type { ReportLayoutRaw } from "./reportLayout.types";

export const fetchReportLayout = async (
  sheetId: string,
): Promise<ReportLayoutRaw | null> => {
  if (!sheetId) {
    return null;
  }

  try {
    const data = await apiClient.get<{
      success: boolean;
      sheetId: string;
      layout: ReportLayoutRaw | null;
    }>(`/api/sheets/${sheetId}/report-layout`);
    return data.layout;
  } catch (_error) {
    // 帳票定義が存在しない、または取得に失敗した場合は null を返す
    return null;
  }
};
