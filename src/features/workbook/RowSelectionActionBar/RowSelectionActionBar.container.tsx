import { useAtomValue, useSetAtom } from "jotai";
import { type FC, type ReactNode, useCallback, useMemo } from "react";
import {
  activeSheetModeAtom,
  collapseSelectionToStartAtom,
  deleteRowsAtom,
  duplicateRowsAtom,
  type InsertPosition,
  insertRowsAtom,
  revertRowsAtom,
  rowStatusesAtom,
  selectedRowIdsAtom,
} from "../stores";
import type { RowSelectionActionBarPresenterProps } from "./RowSelectionActionBar.presenter";

type Props = {
  onAfterAction?: () => void;
  children: (props: RowSelectionActionBarPresenterProps) => ReactNode;
};

export const RowSelectionActionBarContainer: FC<Props> = ({
  onAfterAction,
  children,
}) => {
  const sheetMode = useAtomValue(activeSheetModeAtom);
  const selectedRowIds = useAtomValue(selectedRowIdsAtom);
  const rowStatuses = useAtomValue(rowStatusesAtom);

  const insertRows = useSetAtom(insertRowsAtom);
  const duplicateRows = useSetAtom(duplicateRowsAtom);
  const deleteRows = useSetAtom(deleteRowsAtom);
  const revertRows = useSetAtom(revertRowsAtom);
  const collapseSelection = useSetAtom(collapseSelectionToStartAtom);

  const isVisible = sheetMode === "edit" && selectedRowIds.length >= 2;

  const canRevert = useMemo(
    () => selectedRowIds.some((id) => (rowStatuses[id] ?? "none") !== "none"),
    [selectedRowIds, rowStatuses],
  );

  const canDelete = useMemo(
    () =>
      selectedRowIds.some((id) => (rowStatuses[id] ?? "none") !== "deleted"),
    [selectedRowIds, rowStatuses],
  );

  const handleInsert = useCallback(
    (position: InsertPosition) => {
      if (!isVisible) return;
      insertRows({ rowIds: selectedRowIds, position });
      onAfterAction?.();
    },
    [insertRows, isVisible, onAfterAction, selectedRowIds],
  );

  const handleDuplicate = useCallback(
    (position: InsertPosition) => {
      if (!isVisible) return;
      duplicateRows({ rowIds: selectedRowIds, position });
      onAfterAction?.();
    },
    [duplicateRows, isVisible, onAfterAction, selectedRowIds],
  );

  const handleDelete = useCallback(() => {
    if (!isVisible || !canDelete) return;
    deleteRows(selectedRowIds);
    onAfterAction?.();
  }, [canDelete, deleteRows, isVisible, onAfterAction, selectedRowIds]);

  const handleRevert = useCallback(() => {
    if (!isVisible || !canRevert) return;
    revertRows(selectedRowIds);
    onAfterAction?.();
  }, [canRevert, isVisible, onAfterAction, revertRows, selectedRowIds]);

  const handleClearSelection = useCallback(() => {
    collapseSelection();
    onAfterAction?.();
  }, [collapseSelection, onAfterAction]);

  if (!isVisible) return null;

  return (
    <>
      {children({
        selectedCount: selectedRowIds.length,
        canRevert,
        canDelete,
        onInsert: handleInsert,
        onDuplicate: handleDuplicate,
        onDelete: handleDelete,
        onRevert: handleRevert,
        onClearSelection: handleClearSelection,
      })}
    </>
  );
};
