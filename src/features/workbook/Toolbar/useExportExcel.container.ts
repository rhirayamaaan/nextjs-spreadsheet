import ExcelJS from "exceljs";
import { useStore } from "jotai";
import { useCallback, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { createLogger } from "@/lib/logger";
import {
  activeColumnConfigsAtom,
  activeSheetIdAtom,
  baseCellValuesAtom,
  cellEditsAtom,
  columnNamesAtom,
  columnOrderAtom,
  getLookupValue,
  visibleRowOrderAtom,
} from "../stores";
import { toolbarMessages } from "./i18n";

const logger = createLogger("Workbook:ExportExcel");

export const useExportExcel = () => {
  const store = useStore();
  const { t } = useI18n(toolbarMessages);
  const [isExporting, setIsExporting] = useState(false);

  const exportCurrentSheet = useCallback(async () => {
    const activeSheetId = store.get(activeSheetIdAtom);
    if (!activeSheetId) return;

    setIsExporting(true);
    try {
      const rowOrder = store.get(visibleRowOrderAtom);
      const colOrder = store.get(columnOrderAtom);
      const baseValues = store.get(baseCellValuesAtom);
      const edits = store.get(cellEditsAtom);
      const columnConfigs = store.get(activeColumnConfigsAtom);
      const columnNames = store.get(columnNamesAtom);

      // 参照列（lookup）を右端に配置
      const nonLookupCols = colOrder.filter(
        (colId) => columnConfigs[colId]?.type !== "lookup",
      );
      const lookupCols = colOrder.filter(
        (colId) => columnConfigs[colId]?.type === "lookup",
      );
      const exportColOrder = [...nonLookupCols, ...lookupCols];

      const data: string[][] = [];

      // ヘッダー行を追加（列名の表示）
      const headerRow: string[] = exportColOrder.map(
        (colId, i) =>
          columnNames[colId] || t("defaultColumnName", { index: i + 1 }),
      );
      data.push(headerRow);

      // Construct the 2D array of data representing the spreadsheet
      for (const rowId of rowOrder) {
        const rowData: string[] = [];
        for (const colId of exportColOrder) {
          const config = columnConfigs[colId];
          let value = "";
          if (config && config.type === "lookup") {
            value = getLookupValue(
              store.get,
              { rowId, colId },
              config.lookup,
              baseValues,
            );
          } else {
            const key = `${rowId}-${colId}`;
            value = edits[key] ?? baseValues[key] ?? "";
          }
          rowData.push(value);
        }
        data.push(rowData);
      }

      // Create a new workbook and add a worksheet
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(activeSheetId);

      // Add data to the worksheet
      worksheet.addRows(data);

      // Write to a buffer and trigger download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeSheetId}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      logger.error("Excel export failed", error);
      alert("Excel export failed");
    } finally {
      setIsExporting(false);
    }
  }, [store, t]);

  return { exportCurrentSheet, isExporting };
};
