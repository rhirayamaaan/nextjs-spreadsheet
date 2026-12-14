import { DndContext, pointerWithin } from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
} from "@dnd-kit/sortable";
import { Flex, Spinner } from "@radix-ui/themes";
import { useAtomValue, useSetAtom, useStore } from "jotai";
import {
  type FC,
  type ForwardedRef,
  forwardRef,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useMemo,
} from "react";
import { AppErrorBoundary } from "@/components/ErrorBoundary/AppErrorBoundary";
import { useI18n } from "@/i18n/useI18n";
import { useSuspenseQuery } from "@/lib/query";
import { EmptySheetPresenter } from "../EmptySheet.presenter";
import { getSheetDependencyIds } from "../logics/business/buildSheetData";
import { sheetRecordsQuery } from "../services/sheetRecords/sheetRecords.query";
import {
  activeColumnSummaryValuesAtom,
  activeSheetModeAtom,
  areRequiredFiltersSatisfiedAtom,
  type CellRange,
  type ColumnId,
  clearCopyModeAtom,
  clearSelectedCellsAtom,
  collapseSelectionToStartAtom,
  hasActiveColumnTotalsAtom,
  internalClipboardAtom,
  isColumnId,
  isSubtotalRowId,
  moveSelectionAtom,
  type RowId,
  type Selection,
  type SheetTemplate,
  selectAllRowsAtom,
} from "../stores";
import { sheetMessages } from "./i18n";
import {
  type AxisLayout,
  FooterCell,
  type SheetPresenterProps,
} from "./Sheet.presenter";
import { useSheetClipboard } from "./useSheetClipboard";
import { useSheetColumns } from "./useSheetColumns";
import { useSheetKeyboard } from "./useSheetKeyboard";
import { useSheetOutsideClick } from "./useSheetOutsideClick";
import { type SheetHandle, useSheetVirtualizer } from "./useSheetVirtualizer";

export type { SheetHandle };

export type SheetContainerProps = {
  activeSheetId: string;
  template: SheetTemplate;
  templates: Record<string, SheetTemplate>;
  renderCell: (cellProps: {
    row: number;
    col: number;
    rowId: RowId;
    colId: ColumnId;
    onFinishEditing?: () => void;
  }) => ReactNode;
  renderRowStatus: (statusProps: {
    rowId: RowId;
    rowIndex: number;
  }) => ReactNode;
  renderColumnHeader: (headerProps: {
    col: AxisLayout;
    resizingId: string | number | bigint | null;
    onMouseDownResizer: (
      id: string | number | bigint,
      width: number,
    ) => (event: ReactMouseEvent) => void;
  }) => ReactNode;
  children: (props: SheetPresenterProps) => ReactNode;
};

/**
 * 依存シートを並列で事前フェッチ（Suspense）するコンポーネント
 */
const SheetPrefetcher: FC<{ sheetId: string }> = ({ sheetId }) => {
  useSuspenseQuery(sheetRecordsQuery, sheetId);
  return null;
};

const isFullColumnRange = (range: CellRange, lastCol: number): boolean =>
  Math.min(range.start.col, range.end.col) === 0 &&
  Math.max(range.start.col, range.end.col) === lastCol;

const isRowInRange = (range: CellRange, rowIndex: number): boolean => {
  const minRow = Math.min(range.start.row, range.end.row);
  const maxRow = Math.max(range.start.row, range.end.row);
  return rowIndex >= minRow && rowIndex <= maxRow;
};

const checkAllRowsSelected = (
  selection: Selection,
  displayRowOrder: RowId[],
  columnCount: number,
): boolean => {
  if (columnCount === 0) return false;
  const fullColRanges = selection.filter((range) =>
    isFullColumnRange(range, columnCount - 1),
  );
  if (fullColRanges.length === 0) return false;

  let hasSelectableRow = false;
  for (let i = 0; i < displayRowOrder.length; i++) {
    if (isSubtotalRowId(displayRowOrder[i])) continue;
    hasSelectableRow = true;
    if (!fullColRanges.some((range) => isRowInRange(range, i))) return false;
  }
  return hasSelectableRow;
};

const blurActiveInput = () => {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  if (active.tagName === "INPUT" || active.tagName === "TEXTAREA") {
    active.blur();
  }
};

const SheetInner: FC<
  SheetContainerProps & { sheetRef?: ForwardedRef<SheetHandle> }
> = ({
  activeSheetId,
  renderCell,
  renderRowStatus,
  renderColumnHeader,
  children,
  sheetRef,
}) => {
  const sheetMode = useAtomValue(activeSheetModeAtom);
  const moveSelection = useSetAtom(moveSelectionAtom);
  const clearSelectedCells = useSetAtom(clearSelectedCellsAtom);
  const collapseSelection = useSetAtom(collapseSelectionToStartAtom);
  const internalClipboard = useAtomValue(internalClipboardAtom);
  const clearCopyMode = useSetAtom(clearCopyModeAtom);
  const selectAllRows = useSetAtom(selectAllRowsAtom);

  // 1. 仮想スクロール & レイアウト計測 Hook
  const {
    parentRef,
    rowVirtualizer,
    columnVirtualizer,
    displayRowOrder,
    columnOrder,
    selection,
    activeCell,
    setActiveCell,
    getRowLayout,
    getColumnLayout,
    ensureCellVisible,
    focusSheet,
    handleMouseDown,
    handleScroll,
  } = useSheetVirtualizer({ sheetRef });

  // 2. カラム並び替え (DnD) & カラムリサイズ Hook
  const {
    sortableColumnOrder,
    columnNames,
    activeColumnConfigs,
    sensors,
    handleDragStart,
    handleDragEnd,
    handleChangeColumnWidth,
  } = useSheetColumns();

  const hasSelectableRows = useMemo(
    () => displayRowOrder.some((id) => !isSubtotalRowId(id)),
    [displayRowOrder],
  );

  const isAllRowsSelected = useMemo(
    () => checkAllRowsSelected(selection, displayRowOrder, columnOrder.length),
    [selection, displayRowOrder, columnOrder.length],
  );

  const handleSelectAllRows = useCallback(() => {
    selectAllRows();
    focusSheet();
  }, [selectAllRows, focusSheet]);

  const handleToggleSelectAll = useCallback(() => {
    if (!hasSelectableRows) return;
    if (activeCell !== null) {
      blurActiveInput();
      setActiveCell(null);
    }
    if (isAllRowsSelected) {
      collapseSelection();
    } else {
      selectAllRows();
    }
    focusSheet();
  }, [
    activeCell,
    collapseSelection,
    focusSheet,
    hasSelectableRows,
    isAllRowsSelected,
    selectAllRows,
    setActiveCell,
  ]);

  // 3. キーボードナビゲーション & 追従スクロール Hook
  const { handleKeyDown } = useSheetKeyboard({
    parentRef,
    selection,
    activeCell,
    setActiveCell,
    sheetMode,
    displayRowOrder,
    columnOrder,
    activeColumnConfigs,
    moveSelection,
    clearSelectedCells,
    ensureCellVisible,
    focusSheet,
    isCopyMode: internalClipboard !== null,
    onClearCopyMode: clearCopyMode,
    hasMultiRangeSelection: selection.length > 1,
    onCollapseSelection: collapseSelection,
    onSelectAllRows: handleSelectAllRows,
  });

  // 4. クリップボード貼り付け & 選択終了監視 Hook
  useSheetClipboard();

  // 5. シート外クリック検知 & 編集セル確定 Hook
  useSheetOutsideClick({
    parentRef,
    activeCell,
    setActiveCell,
  });

  const { t } = useI18n(sheetMessages);
  const virtualRows = rowVirtualizer.getVirtualItems();
  const virtualCols = columnVirtualizer.getVirtualItems();

  const composedColumns = useMemo(
    () =>
      virtualCols.map((col) => ({
        id: col.key,
        index: col.index,
        start: col.start,
        size: col.size,
        label:
          columnNames[col.key as ColumnId] ??
          t("defaultColumnName", { index: col.index + 1 }),
      })),
    [virtualCols, columnNames, t],
  );

  const composedRows = useMemo(
    () =>
      virtualRows.map((item) => ({
        id: item.key,
        index: item.index,
        start: item.start,
        size: item.size,
        status: renderRowStatus({
          rowId: item.key as RowId,
          rowIndex: item.index,
        }),
        cells: composedColumns.map((col) =>
          renderCell({
            row: item.index,
            col: col.index,
            rowId: item.key as RowId,
            colId: col.id as ColumnId,
            onFinishEditing: focusSheet,
          }),
        ),
      })),
    [virtualRows, composedColumns, focusSheet, renderCell, renderRowStatus],
  );

  const hasFooter = useAtomValue(hasActiveColumnTotalsAtom);
  const summaryValues = useAtomValue(activeColumnSummaryValuesAtom);

  const renderHeaderCell = useCallback(
    (
      col: AxisLayout,
      resizingId: string | number | bigint | null,
      handleMouseDownResizer: (
        id: string | number | bigint,
        width: number,
      ) => (event: ReactMouseEvent) => void,
    ) =>
      renderColumnHeader({
        col,
        resizingId,
        onMouseDownResizer: handleMouseDownResizer,
      }),
    [renderColumnHeader],
  );

  const renderFooterCell = useCallback(
    (col: AxisLayout) => {
      const colId = isColumnId(col.id) ? col.id : null;
      const value = colId ? summaryValues[colId] : "";
      return <FooterCell value={value} />;
    },
    [summaryValues],
  );

  const copyRange = useMemo(
    () =>
      internalClipboard && internalClipboard.sourceSheetId === activeSheetId
        ? {
            start: internalClipboard.sourceRange.start,
            end: internalClipboard.sourceRange.end,
          }
        : null,
    [internalClipboard, activeSheetId],
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={sortableColumnOrder}
        strategy={horizontalListSortingStrategy}
      >
        {children({
          ref: parentRef,
          selection,
          copyRange,
          rows: composedRows,
          columns: composedColumns,
          totalWidth: columnVirtualizer.getTotalSize(),
          totalHeight: rowVirtualizer.getTotalSize(),
          getRowLayout,
          getColumnLayout,
          isAllRowsSelected,
          hasSelectableRows,
          onToggleSelectAll: handleToggleSelectAll,
          onChangeColumnWidth: handleChangeColumnWidth,
          renderHeaderCell,
          hasFooter,
          renderFooterCell,
          onKeyDown: handleKeyDown,
          onMouseDown: handleMouseDown,
          onScroll: handleScroll,
        })}
      </SortableContext>
    </DndContext>
  );
};

export const SheetContainer = forwardRef<SheetHandle, SheetContainerProps>(
  (props, ref) => {
    const { activeSheetId, templates } = props;
    const store = useStore();
    const areRequiredFiltersSatisfied = useAtomValue(
      areRequiredFiltersSatisfiedAtom,
    );
    const neededSheetIds = useMemo(() => {
      return getSheetDependencyIds(activeSheetId, templates);
    }, [activeSheetId, templates]);

    const handleReset = useCallback(() => {
      for (const id of neededSheetIds) {
        store.set(sheetRecordsQuery(id));
      }
    }, [store, neededSheetIds]);

    return (
      <AppErrorBoundary
        boundaryName="SheetContainer"
        variant="inline"
        resetKeys={[activeSheetId]}
        onReset={handleReset}
      >
        <Suspense
          fallback={
            <Flex align="center" justify="center" width="100%" height="100%">
              <Spinner size="3" />
            </Flex>
          }
        >
          {/* 兄弟要素としてマウントすることで全依存シートを並列フェッチ (ウォーターフォール解消) */}
          {neededSheetIds.map((id) => (
            <SheetPrefetcher key={id} sheetId={id} />
          ))}
          {areRequiredFiltersSatisfied ? (
            <SheetInner {...props} sheetRef={ref} />
          ) : (
            <EmptySheetPresenter variant="search-required" />
          )}
        </Suspense>
      </AppErrorBoundary>
    );
  },
);
SheetContainer.displayName = "SheetContainer";
