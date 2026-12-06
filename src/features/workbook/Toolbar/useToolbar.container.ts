import { useAtom, useAtomValue } from "jotai";
import { useCallback } from "react";
import { useCurrentLocale } from "@/i18n/context";
import { useI18n } from "@/i18n/useI18n";
import { isLocale } from "@/i18n/utils";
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
  const { locale, setLocale, isPending: isLocalePending } = useCurrentLocale();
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

  const handleLocaleChange = useCallback(
    (value: string) => {
      if (!isLocale(value) || value === locale) {
        return;
      }

      track("common/locale/change", {
        from: locale,
        to: value,
      });
      setLocale(value);
    },
    [locale, setLocale, track],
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
    locale,
    onLocaleChange: handleLocaleChange,
    isLocalePending,
    isExportingExcel,
    isExportingPdf,
    isExportingReportPdf,
    isReportPdfDisabled,
    reportPdfDisabledReason,
    isSaving,
  };
};
