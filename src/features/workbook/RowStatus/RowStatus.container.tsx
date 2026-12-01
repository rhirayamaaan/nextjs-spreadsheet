import { useAtomValue, useSetAtom, useStore } from "jotai";
import {
  type FC,
  memo,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useMemo,
} from "react";
import {
  activeCellAtom,
  activeSheetModeAtom,
  deleteRowsAtom,
  duplicateRowsAtom,
  type InsertPosition,
  insertRowsAtom,
  isRowSelectedFamily,
  isSubtotalRowId,
  type RowId,
  revertRowsAtom,
  rowStatusesAtom,
  selectedRowIdsAtom,
  selectionAtom,
  selectRowRangeAtom,
  workbookStatusAtom,
} from "../stores";
import type { RowStatusPresenterProps } from "./RowStatus.presenter";

type Props = {
  rowId: RowId;
  rowIndex: number;
  children: (props: RowStatusPresenterProps) => ReactNode;
};

const blurActiveInput = () => {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  if (active.tagName === "INPUT" || active.tagName === "TEXTAREA") {
    active.blur();
  }
};

export const RowStatusContainer: FC<Props> = memo(
  ({ rowId, rowIndex, children }) => {
    const store = useStore();
    const rowStatuses = useAtomValue(rowStatusesAtom);
    const sheetMode = useAtomValue(activeSheetModeAtom);
    const isSelected = useAtomValue(isRowSelectedFamily(rowIndex));
    const selectedRowIds = useAtomValue(selectedRowIdsAtom);

    const insertRows = useSetAtom(insertRowsAtom);
    const duplicateRows = useSetAtom(duplicateRowsAtom);
    const deleteRows = useSetAtom(deleteRowsAtom);
    const revertRows = useSetAtom(revertRowsAtom);
    const selectRowRange = useSetAtom(selectRowRangeAtom);
    const setActiveCell = useSetAtom(activeCellAtom);
    const setWorkbookStatus = useSetAtom(workbookStatusAtom);

    const isSubtotal = isSubtotalRowId(rowId);
    const isReadOnly = sheetMode === "inquiry" || isSubtotal;

    const status = isSubtotal ? "none" : (rowStatuses[rowId] ?? "none");
    const popoverId = `menu-${rowId}`;

    const isMultiRowTarget = isSelected && selectedRowIds.length > 1;
    const targetRowIds = useMemo(
      () => (isMultiRowTarget ? selectedRowIds : [rowId]),
      [isMultiRowTarget, selectedRowIds, rowId],
    );

    const selectedCount = isMultiRowTarget ? selectedRowIds.length : 1;

    const canRevert = useMemo(
      () => targetRowIds.some((id) => (rowStatuses[id] ?? "none") !== "none"),
      [targetRowIds, rowStatuses],
    );

    const canDelete = useMemo(
      () =>
        targetRowIds.some((id) => (rowStatuses[id] ?? "none") !== "deleted"),
      [targetRowIds, rowStatuses],
    );

    const handleMouseDown = useCallback(
      (event: ReactMouseEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();

        if (store.get(activeCellAtom) !== null) {
          blurActiveInput();
          setActiveCell(null);
        }

        setWorkbookStatus("selecting");
        const currentSelection = store.get(selectionAtom);
        const startRow =
          event.shiftKey && currentSelection
            ? currentSelection.start.row
            : rowIndex;
        selectRowRange({ startRow, endRow: rowIndex });
      },
      [rowIndex, selectRowRange, setActiveCell, setWorkbookStatus, store],
    );

    const handleMouseEnter = useCallback(
      (event: ReactMouseEvent<HTMLDivElement>) => {
        if (event.buttons !== 1) return;
        if (store.get(workbookStatusAtom) !== "selecting") return;
        const currentSelection = store.get(selectionAtom);
        if (!currentSelection) return;
        selectRowRange({
          startRow: currentSelection.start.row,
          endRow: rowIndex,
        });
      },
      [rowIndex, selectRowRange, store],
    );

    const handleMenuOpenChange = useCallback(
      (open: boolean) => {
        if (open && !isSelected) {
          selectRowRange({ startRow: rowIndex, endRow: rowIndex });
        }
      },
      [isSelected, rowIndex, selectRowRange],
    );

    const handleInsertRow = useCallback(
      (position: InsertPosition) => {
        if (isReadOnly) return;
        insertRows({ rowIds: targetRowIds, position });
      },
      [insertRows, isReadOnly, targetRowIds],
    );

    const handleDuplicateRow = useCallback(
      (position: InsertPosition) => {
        if (isReadOnly) return;
        duplicateRows({ rowIds: targetRowIds, position });
      },
      [duplicateRows, isReadOnly, targetRowIds],
    );

    const handleDeleteRow = useCallback(() => {
      if (isReadOnly) return;
      deleteRows(targetRowIds);
    }, [deleteRows, isReadOnly, targetRowIds]);

    const handleRevertRow = useCallback(() => {
      if (isReadOnly) return;
      revertRows(targetRowIds);
    }, [isReadOnly, revertRows, targetRowIds]);

    return (
      <>
        {children({
          status,
          popoverId,
          isSubtotal,
          isReadOnly,
          isSelected,
          selectedCount,
          canRevert,
          canDelete,
          onMouseDown: handleMouseDown,
          onMouseEnter: handleMouseEnter,
          onMenuOpenChange: handleMenuOpenChange,
          onInsertRow: handleInsertRow,
          onDuplicateRow: handleDuplicateRow,
          onDeleteRow: handleDeleteRow,
          onRevertRow: handleRevertRow,
        })}
      </>
    );
  },
);

RowStatusContainer.displayName = "RowStatusContainer";
