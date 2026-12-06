import { useAtom, useAtomValue } from "jotai";
import { useCallback } from "react";
import { useI18n } from "@/i18n/useI18n";
import { useAccessLog } from "@/lib/analytics/useAccessLog";
import { activeSheetIdAtom, activeSheetModeAtom } from "../stores";
import type { SheetMode } from "../stores/types";
import { toolbarMessages } from "./i18n";
import type { ToolbarPresenterProps } from "./Toolbar.presenter";
import { useExportExcel } from "./useExportExcel.container";
import { useExportPdf } from "./useExportPdf.container";

export type UseToolbarParams = {
  sheetName?: string;
  hasActiveSheet?: boolean;
  onOpenMenu?: () => void;
  onSave?: () => void | Promise<void>;
  isSaving?: boolean;
};

export const useToolbar = ({
  sheetName,
  hasActiveSheet,
  onOpenMenu,
  onSave,
  isSaving,
}: UseToolbarParams): ToolbarPresenterProps => {
  const { t } = useI18n(toolbarMessages);
  const activeSheetId = useAtomValue(activeSheetIdAtom);
  const [sheetMode, setSheetMode] = useAtom(activeSheetModeAtom);
  const { track, wrapClick } = useAccessLog();
  const { exportCurrentSheet, isExporting: isExportingExcel } =
    useExportExcel();
  const {
    previewCurrentSheetPdf,
    previewCurrentSheetReportPdf,
    isExportingPdf,
    isExportingReportPdf,
    hasReportLayout,
    isPreconditionSatisfied,
    unfulfilledFilterLabels,
    isReportPdfDisabled,
  } = useExportPdf();

  const reportPdfDisabledReason = !hasReportLayout
    ? undefined
    : !isPreconditionSatisfied
      ? unfulfilledFilterLabels && unfulfilledFilterLabels.length > 0
        ? t("reportPdfRequiresSpecificFilter", {
            fields: unfulfilledFilterLabels.join(t("fieldDelimiter")),
          })
        : t("reportPdfRequiresFilter")
      : undefined;

  const handleModeChange = useCallback(
    (mode: SheetMode) => {
      track("workbook/toolbar/mode_change", {
        sheetId: activeSheetId,
        mode,
      });
      setSheetMode(mode);
    },
    [activeSheetId, setSheetMode, track],
  );

  return {
    sheetName,
    hasActiveSheet,
    sheetMode,
    onModeChange: handleModeChange,
    onExport: wrapClick(
      "workbook/toolbar/export_excel",
      { sheetId: activeSheetId },
      exportCurrentSheet,
    ),
    onPreviewPdf: wrapClick(
      "workbook/toolbar/preview_pdf",
      { sheetId: activeSheetId },
      previewCurrentSheetPdf,
    ),
    onPreviewReportPdf: wrapClick(
      "workbook/toolbar/preview_report_pdf",
      { sheetId: activeSheetId },
      previewCurrentSheetReportPdf,
    ),
    onSave,
    onOpenMenu: onOpenMenu
      ? wrapClick("workbook/menu/open", { sheetId: activeSheetId }, onOpenMenu)
      : undefined,
    isExportingExcel,
    isExportingPdf,
    isExportingReportPdf,
    isReportPdfDisabled,
    reportPdfDisabledReason,
    isSaving,
  };
};
