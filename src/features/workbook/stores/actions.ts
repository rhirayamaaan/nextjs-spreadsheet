import { atom, type Getter, type Setter } from "jotai";
import { sheetRecordsQuery } from "../services/sheetRecords/sheetRecords.query";
import { baseCellValuesAtom } from "./base";
import {
  activeColumnConfigsAtom,
  columnConfigsAtom,
  isColumnReadOnly,
} from "./binding";
import {
  cellFamily,
  columnNamesAtom,
  columnOrderAtom,
  rowOrderAtom,
} from "./derived";
import {
  cellCustomStatusesAtom,
  cellEditsAtom,
  modifiedRowOrdersAtom,
  rowStatusesAtom,
  touchedCellsAtom,
} from "./edit";
import { activeColumnFiltersAtom, visibleRowOrderAtom } from "./filter";
import { displayRowOrderAtom } from "./inquiry";
import { sheetTemplatesAtom } from "./templates";
import {
  type CellAddress,
  type CellRange,
  type CellStatusInfo,
  type ColumnConfig,
  type ColumnId,
  type CopiedCellEntry,
  createColumnId,
  createRowId,
  getActiveSelectionRange,
  type InsertPosition,
  isSubtotalRowId,
  type LookupColumnDefinition,
  type MoveDirection,
  type PasteColumnMismatch,
  type PulldownMode,
  parseRowIndex,
  type RowId,
  type RowStatus,
} from "./types";
import {
  activeSheetIdAtom,
  internalClipboardAtom,
  pendingPasteConfirmationAtom,
  selectionAtom,
} from "./ui";
import {
  asyncValidationControllers,
  asyncValidationErrorsAtom,
  validatingCellsAtom,
} from "./validation";

export const resetRowStatusesAtom = atom(null, (get, set) => {
  const activeRowIds = get(rowOrderAtom);
  const currentStatuses = { ...get(rowStatusesAtom) };

  // Only reset statuses for rows in the active sheet
  activeRowIds.forEach((id) => {
    delete currentStatuses[id];
  });

  set(rowStatusesAtom, currentStatuses);
});

/**
 * フィルター選択肢と基準行の値から、新規セルに補完する値を決定する純粋関数
 */
const pickPrefillValue = (
  selectedValues: string[],
  sourceValue?: string,
): string | undefined => {
  if (sourceValue && selectedValues.includes(sourceValue)) {
    return sourceValue;
  }
  return selectedValues.find((val) => val !== "") ?? selectedValues[0];
};

/**
 * 列が穴埋め入力の対象かを判定するガード
 */
const isPrefillableColumn = (config?: ColumnConfig): boolean =>
  !isColumnReadOnly(config);

/**
 * 新規行に対してアクティブなフィルター条件から穴埋めする編集差分を生成
 */
const resolvePrefillValuesForNewRow = (
  get: Getter,
  newRowId: RowId,
  sourceRowId?: RowId,
): Record<string, string> => {
  const filters = get(activeColumnFiltersAtom);
  const configs = get(activeColumnConfigsAtom);
  const edits = get(cellEditsAtom);
  const baseValues = get(baseCellValuesAtom);

  const prefillEdits: Record<string, string> = {};

  for (const [colId, filter] of Object.entries(filters)) {
    if (!isPrefillableColumn(configs[colId as ColumnId])) continue;
    if (!filter?.selectedValues?.length) continue;

    const sourceKey = sourceRowId ? `${sourceRowId}-${colId}` : undefined;
    const sourceValue = sourceKey
      ? (edits[sourceKey] ?? baseValues[sourceKey])
      : undefined;

    const fillValue = pickPrefillValue(filter.selectedValues, sourceValue);
    if (fillValue) {
      prefillEdits[`${newRowId}-${colId}`] = fillValue;
    }
  }

  return prefillEdits;
};

export const addRowAtom = atom(null, (get, set) => {
  const newId = createRowId();
  const rowOrder = get(rowOrderAtom);
  const prefillEdits = resolvePrefillValuesForNewRow(get, newId);

  set(rowOrderAtom, [...rowOrder, newId]);
  set(cellEditsAtom, {
    ...get(cellEditsAtom),
    ...prefillEdits,
  });
  set(rowStatusesAtom, {
    ...get(rowStatusesAtom),
    [newId]: "added",
  });
  set(internalClipboardAtom, null);
});

/**
 * 指定された連続行ID群を基準にして、rowOrder 上の隣接連続ブロックへ分割する。
 * Phase 1 では単一ブロックとして機能し、Phase 2 の非連続選択時にもそのまま拡張可能。
 */
const buildRowOrderIndexMap = (rowOrder: RowId[]): Map<RowId, number> => {
  const indexMap = new Map<RowId, number>();
  rowOrder.forEach((id, idx) => {
    indexMap.set(id, idx);
  });
  return indexMap;
};

const sortOperableRowIds = (
  rowIds: RowId[],
  indexMap: Map<RowId, number>,
): RowId[] =>
  rowIds
    .filter((id) => !isSubtotalRowId(id) && indexMap.has(id))
    .sort((a, b) => (indexMap.get(a) ?? 0) - (indexMap.get(b) ?? 0));

/**
 * 選択された行ID一覧を表示順の連続ブロック単位（RowId[][]）に分割する
 */
const splitIntoContiguousBlocks = (
  rowIds: RowId[],
  rowOrder: RowId[],
): RowId[][] => {
  const indexMap = buildRowOrderIndexMap(rowOrder);
  const sorted = sortOperableRowIds(rowIds, indexMap);
  if (sorted.length === 0) return [];

  const blocks: RowId[][] = [];
  let currentBlock: RowId[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prevIdx = indexMap.get(sorted[i - 1]) ?? -1;
    const currIdx = indexMap.get(sorted[i]) ?? -1;
    if (currIdx === prevIdx + 1) {
      currentBlock.push(sorted[i]);
    } else {
      blocks.push(currentBlock);
      currentBlock = [sorted[i]];
    }
  }
  blocks.push(currentBlock);
  return blocks;
};

/**
 * 選択範囲配列と対象 rowIds から、挿入・複製用のブロック配列を解決する
 * - 複数レンジが選択されている場合は、各レンジを独立したブロックとして扱う
 * - 単一レンジまたは個別指定の場合は、連続行を 1 ブロックにまとめる
 */
const resolveInsertBlocks = (
  get: Getter,
  rowIds: RowId[],
  displayRowOrder: RowId[],
): RowId[][] => {
  const selection = get(selectionAtom);
  if (rowIds.length <= 1 || selection.length <= 1) {
    return splitIntoContiguousBlocks(rowIds, displayRowOrder);
  }

  const targetSet = new Set(rowIds);
  const indexMap = buildRowOrderIndexMap(displayRowOrder);
  const blocks: RowId[][] = [];

  for (const range of selection) {
    const minRow = Math.max(0, Math.min(range.start.row, range.end.row));
    const maxRow = Math.min(
      displayRowOrder.length - 1,
      Math.max(range.start.row, range.end.row),
    );
    const block: RowId[] = [];
    for (let r = minRow; r <= maxRow; r++) {
      const id = displayRowOrder[r];
      if (id && !isSubtotalRowId(id) && targetSet.has(id)) {
        block.push(id);
      }
    }
    if (block.length > 0) {
      blocks.push(block);
    }
  }

  if (blocks.length === 0) {
    return splitIntoContiguousBlocks(rowIds, displayRowOrder);
  }

  return blocks.sort(
    (a, b) => (indexMap.get(a[0]) ?? 0) - (indexMap.get(b[0]) ?? 0),
  );
};

/**
 * 新規作成された行ブロック群を選択状態に更新するヘルパー（複数行操作時のみ）
 */
const selectCreatedRowBlocks = (
  get: Getter,
  set: Setter,
  createdBlocks: RowId[][],
) => {
  const totalCreated = createdBlocks.reduce((sum, b) => sum + b.length, 0);
  if (totalCreated <= 1) return;

  const displayRowOrder = get(displayRowOrderAtom);
  const columnOrder = get(columnOrderAtom);
  const lastCol = Math.max(0, columnOrder.length - 1);
  const ranges: CellRange[] = [];

  for (const block of createdBlocks) {
    const firstIdx = displayRowOrder.indexOf(block[0]);
    const lastIdx = displayRowOrder.indexOf(block[block.length - 1]);
    if (firstIdx === -1 || lastIdx === -1) continue;
    ranges.push({
      start: { row: firstIdx, col: 0 },
      end: { row: lastIdx, col: lastCol },
    });
  }

  if (ranges.length > 0) {
    set(selectionAtom, ranges);
  }
};

/**
 * 連続ブロック単位で新規行（空行または複製行）を一括挿入する共通ヘルパー
 */
const insertRowBlocks = (
  get: Getter,
  set: Setter,
  rowIds: RowId[],
  position: InsertPosition,
  createRowEdits: (
    newRowId: RowId,
    sourceRowId: RowId,
    anchorId: RowId,
  ) => Record<string, string>,
) => {
  const rowOrder = get(rowOrderAtom);
  const displayRowOrder = get(displayRowOrderAtom);
  const blocks = resolveInsertBlocks(get, rowIds, displayRowOrder);
  if (blocks.length === 0) return;

  const newRowOrder = [...rowOrder];
  const nextEdits = { ...get(cellEditsAtom) };
  const nextStatuses = { ...get(rowStatusesAtom) };
  const createdBlocks: RowId[][] = [];

  // 後ろのブロックから挿入してインデックスのズレを防ぐ
  for (let b = blocks.length - 1; b >= 0; b--) {
    const block = blocks[b];
    const anchorId = position === "above" ? block[0] : block[block.length - 1];
    const anchorIndex = newRowOrder.indexOf(anchorId);
    if (anchorIndex === -1) continue;

    const insertIndex = position === "above" ? anchorIndex : anchorIndex + 1;
    const newIds = block.map((sourceRowId) => {
      const newId = createRowId();
      Object.assign(nextEdits, createRowEdits(newId, sourceRowId, anchorId));
      nextStatuses[newId] = "added";
      return newId;
    });

    newRowOrder.splice(insertIndex, 0, ...newIds);
    createdBlocks.unshift(newIds);
  }

  set(rowOrderAtom, newRowOrder);
  set(cellEditsAtom, nextEdits);
  set(rowStatusesAtom, nextStatuses);
  set(internalClipboardAtom, null);
  selectCreatedRowBlocks(get, set, createdBlocks);
};

export const insertRowsAtom = atom(
  null,
  (
    get,
    set,
    { rowIds, position }: { rowIds: RowId[]; position: InsertPosition },
  ) => {
    insertRowBlocks(get, set, rowIds, position, (newId, _sourceId, anchorId) =>
      resolvePrefillValuesForNewRow(get, newId, anchorId),
    );
  },
);

export const insertRowAtom = atom(
  null,
  (
    _get,
    set,
    { rowId, position }: { rowId: RowId; position: InsertPosition },
  ) => {
    set(insertRowsAtom, { rowIds: [rowId], position });
  },
);

export const deleteRowsAtom = atom(null, (get, set, rowIds: RowId[]) => {
  const validIds = rowIds.filter((id) => !isSubtotalRowId(id));
  if (validIds.length === 0) return;

  const nextStatuses = { ...get(rowStatusesAtom) };
  for (const rowId of validIds) {
    nextStatuses[rowId] = "deleted";
  }
  set(rowStatusesAtom, nextStatuses);
  set(internalClipboardAtom, null);
});

export const deleteRowAtom = atom(null, (_get, set, rowId: RowId) => {
  set(deleteRowsAtom, [rowId]);
});

const hasAnyPrefix = (key: string, prefixes: string[]): boolean =>
  prefixes.some((prefix) => key.startsWith(prefix));

const filterOutRowPrefixes = <T>(
  record: Record<string, T>,
  prefixes: string[],
): { next: Record<string, T>; changed: boolean } => {
  let changed = false;
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    if (hasAnyPrefix(key, prefixes)) {
      changed = true;
      continue;
    }
    next[key] = value;
  }
  return { next, changed };
};

/**
 * 対象行に紐づくセル単位の状態・非同期バリデーションを破棄する
 */
const clearRowCellStates = (get: Getter, set: Setter, prefixes: string[]) => {
  const editsResult = filterOutRowPrefixes(get(cellEditsAtom), prefixes);
  if (editsResult.changed) set(cellEditsAtom, editsResult.next);

  const customResult = filterOutRowPrefixes(
    get(cellCustomStatusesAtom),
    prefixes,
  );
  if (customResult.changed) set(cellCustomStatusesAtom, customResult.next);

  const asyncErrResult = filterOutRowPrefixes(
    get(asyncValidationErrorsAtom),
    prefixes,
  );
  if (asyncErrResult.changed) {
    set(asyncValidationErrorsAtom, asyncErrResult.next);
  }

  const touched = get(touchedCellsAtom);
  const nextTouched = new Set(
    Array.from(touched).filter((k) => !hasAnyPrefix(k, prefixes)),
  );
  if (nextTouched.size !== touched.size) {
    set(touchedCellsAtom, nextTouched);
  }

  const validating = get(validatingCellsAtom);
  const nextValidating = new Set(validating);
  for (const key of validating) {
    if (!hasAnyPrefix(key, prefixes)) continue;
    asyncValidationControllers.get(key)?.abort();
    asyncValidationControllers.delete(key);
    nextValidating.delete(key);
  }
  if (nextValidating.size !== validating.size) {
    set(validatingCellsAtom, nextValidating);
  }
};

/**
 * 行数減少によって選択範囲が範囲外になった場合、有効な最大行へクランプする
 */
const clampSelectionToDisplayRows = (get: Getter, set: Setter) => {
  const selection = get(selectionAtom);
  if (selection.length === 0) return;

  const displayRowOrder = get(displayRowOrderAtom);
  if (displayRowOrder.length === 0) {
    set(selectionAtom, []);
    return;
  }

  const maxValidRow = displayRowOrder.length - 1;
  const hasOutOfRange = selection.some(
    (range) => range.start.row > maxValidRow || range.end.row > maxValidRow,
  );
  if (!hasOutOfRange) return;

  set(
    selectionAtom,
    selection.map((range) => ({
      start: {
        row: Math.min(range.start.row, maxValidRow),
        col: range.start.col,
      },
      end: {
        row: Math.min(range.end.row, maxValidRow),
        col: range.end.col,
      },
    })),
  );
};

/**
 * 複数行単位で編集・削除などの変更差分および関連エラーを破棄し、修正前の状態へ一括で戻す
 */
export const revertRowsAtom = atom(null, (get, set, rowIds: RowId[]) => {
  const rowStatuses = get(rowStatusesAtom);
  const targetIds = rowIds.filter(
    (id) => !isSubtotalRowId(id) && (rowStatuses[id] ?? "none") !== "none",
  );
  if (targetIds.length === 0) return;

  clearRowCellStates(
    get,
    set,
    targetIds.map((id) => `${id}-`),
  );

  // 新規追加行（既存レコード由来でない行）を戻す場合は行リストからも除外する
  const activeSheetId = get(activeSheetIdAtom);
  const removedNewRowIds = new Set<RowId>();
  const nextStatuses = { ...rowStatuses };

  for (const rowId of targetIds) {
    const isNewRow =
      rowStatuses[rowId] === "added" ||
      (activeSheetId !== null && parseRowIndex(rowId, activeSheetId) === null);
    if (isNewRow) removedNewRowIds.add(rowId);
    delete nextStatuses[rowId];
  }

  if (removedNewRowIds.size > 0) {
    set(rowOrderAtom, (prev) => prev.filter((id) => !removedNewRowIds.has(id)));
  }
  set(rowStatusesAtom, nextStatuses);
  set(internalClipboardAtom, null);
  clampSelectionToDisplayRows(get, set);
});

/**
 * 行単位で編集・削除などの変更差分および関連エラーを破棄し、修正前の状態へ戻す
 */
export const revertRowAtom = atom(null, (_get, set, rowId: RowId) => {
  set(revertRowsAtom, [rowId]);
});

const copyEditableRowCells = (
  get: Getter,
  sourceRowId: RowId,
  targetRowId: RowId,
  columnOrder: ColumnId[],
  configs: Record<ColumnId, ColumnConfig>,
): Record<string, string> => {
  const copiedEdits: Record<string, string> = {};
  for (const colId of columnOrder) {
    if (isColumnReadOnly(configs[colId])) continue;
    const value = get(cellFamily({ rowId: sourceRowId, colId }));
    if (value !== "") copiedEdits[`${targetRowId}-${colId}`] = value;
  }
  return copiedEdits;
};

export const duplicateRowsAtom = atom(
  null,
  (
    get,
    set,
    { rowIds, position }: { rowIds: RowId[]; position: InsertPosition },
  ) => {
    const columnOrder = get(columnOrderAtom);
    const configs = get(activeColumnConfigsAtom);

    insertRowBlocks(get, set, rowIds, position, (newId, sourceRowId) =>
      copyEditableRowCells(get, sourceRowId, newId, columnOrder, configs),
    );
  },
);

export const duplicateRowAtom = atom(
  null,
  (
    _get,
    set,
    { rowId, position }: { rowId: RowId; position: InsertPosition },
  ) => {
    set(duplicateRowsAtom, { rowIds: [rowId], position });
  },
);

const getCellBaseValue = (
  get: Getter,
  rowId: RowId,
  colId: ColumnId,
  activeSheetId: string | null,
  baseValues: Record<string, string>,
): string => {
  if (activeSheetId) {
    const rowIndex = parseRowIndex(rowId, activeSheetId);
    if (rowIndex !== null) {
      const records = get(sheetRecordsQuery.sync(activeSheetId));
      return records[rowIndex]?.[colId] ?? "";
    }
  }
  return baseValues[`${rowId}-${colId}`] ?? "";
};

const isCellEditable = (
  colConfig: ColumnConfig | undefined,
  rowId: RowId,
): boolean => {
  if (isSubtotalRowId(rowId)) {
    return false;
  }
  return !isColumnReadOnly(colConfig);
};

const applyCellEdit = (
  nextEdits: Record<string, string>,
  nextRowStatuses: Record<RowId, RowStatus>,
  rowId: RowId,
  colId: ColumnId,
  baseValue: string,
  newValue: string,
): boolean => {
  const key = `${rowId}-${colId}`;
  const currentValue = key in nextEdits ? nextEdits[key] : baseValue;
  if (currentValue === newValue) return false;

  const currentStatus = nextRowStatuses[rowId] ?? "none";

  if (newValue !== baseValue) {
    nextEdits[key] = newValue;
    if (currentStatus === "none" || currentStatus === "deleted") {
      nextRowStatuses[rowId] = "edited";
    }
    return true;
  }

  delete nextEdits[key];
  const hasOtherEditsInRow = Object.keys(nextEdits).some((k) =>
    k.startsWith(`${rowId}-`),
  );
  if (!hasOtherEditsInRow) {
    if (currentStatus === "edited" || currentStatus === "deleted") {
      delete nextRowStatuses[rowId];
    }
  } else if (currentStatus === "deleted") {
    nextRowStatuses[rowId] = "edited";
  }
  return true;
};

type SelectionBounds = {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
};

const normalizeSelectionBounds = (range: CellRange): SelectionBounds => ({
  minRow: Math.min(range.start.row, range.end.row),
  maxRow: Math.max(range.start.row, range.end.row),
  minCol: Math.min(range.start.col, range.end.col),
  maxCol: Math.max(range.start.col, range.end.col),
});

const isSingleValueFill = (
  rowsData: readonly (readonly unknown[])[],
  bounds: SelectionBounds,
): boolean =>
  rowsData.length === 1 &&
  rowsData[0].length === 1 &&
  (bounds.minRow !== bounds.maxRow || bounds.minCol !== bounds.maxCol);

const applyPasteValues = (get: Getter, set: Setter, rowsData: string[][]) => {
  const activeRange = getActiveSelectionRange(get(selectionAtom));
  if (!activeRange || rowsData.length === 0) return;

  const visibleRowOrder = get(visibleRowOrderAtom);
  const columnOrder = get(columnOrderAtom);
  const activeConfigs = get(activeColumnConfigsAtom);
  const activeSheetId = get(activeSheetIdAtom);
  const baseValues = get(baseCellValuesAtom);
  const currentEdits = get(cellEditsAtom);
  const currentRowStatuses = get(rowStatusesAtom);

  const bounds = normalizeSelectionBounds(activeRange);
  const { minRow, maxRow, minCol, maxCol } = bounds;

  const nextEdits = { ...currentEdits };
  const nextRowStatuses: Record<RowId, RowStatus> = { ...currentRowStatuses };

  const tryOverwrite = (
    rowId: RowId,
    colId: ColumnId,
    newValue: string,
  ): boolean => {
    if (!isCellEditable(activeConfigs[colId], rowId)) {
      return false;
    }
    const baseValue = getCellBaseValue(
      get,
      rowId,
      colId,
      activeSheetId,
      baseValues,
    );
    return applyCellEdit(
      nextEdits,
      nextRowStatuses,
      rowId,
      colId,
      baseValue,
      newValue,
    );
  };

  const isSingleValueToRange = isSingleValueFill(rowsData, bounds);

  // lookup 列は上書き対象からスキップして次の列へ割り当てる
  const targetColIndices = columnOrder
    .map((colId, idx) => ({ colId, idx }))
    .filter(
      ({ colId, idx }) =>
        idx >= minCol && activeConfigs[colId]?.type !== "lookup",
    )
    .map(({ idx }) => idx);

  const targetRows = visibleRowOrder.slice(minRow, minRow + rowsData.length);

  const targetCells = isSingleValueToRange
    ? visibleRowOrder
        .slice(minRow, maxRow + 1)
        .flatMap((rowId) =>
          columnOrder
            .slice(minCol, maxCol + 1)
            .map((colId) => ({ rowId, colId, value: rowsData[0][0] })),
        )
    : targetRows.flatMap((rowId, rOffset) =>
        rowsData[rOffset]
          .slice(0, targetColIndices.length)
          .map((value, cOffset) => ({
            rowId,
            colId: columnOrder[targetColIndices[cOffset]],
            value,
          })),
      );

  const hasChanges = targetCells.reduce(
    (changed, cell) =>
      tryOverwrite(cell.rowId, cell.colId, cell.value) || changed,
    false,
  );

  if (
    !isSingleValueToRange &&
    targetRows.length > 0 &&
    columnOrder.length > 0
  ) {
    const maxPastedRow = minRow + targetRows.length - 1;
    const pastedColCount = rowsData.reduce(
      (max, row) =>
        Math.max(max, Math.min(row.length, targetColIndices.length)),
      0,
    );
    const maxPastedCol =
      pastedColCount > 0 ? targetColIndices[pastedColCount - 1] : minCol;

    set(selectionAtom, [
      {
        start: { row: minRow, col: minCol },
        end: {
          row: Math.min(maxPastedRow, visibleRowOrder.length - 1),
          col: Math.min(maxPastedCol, columnOrder.length - 1),
        },
      },
    ]);
  }

  if (hasChanges) {
    set(cellEditsAtom, nextEdits);
    set(rowStatusesAtom, nextRowStatuses);
  }
};

export const pasteCellsAtom = atom(null, (get, set, rowsData: string[][]) => {
  applyPasteValues(get, set, rowsData);
});

const formatTsvCell = (value: string): string => {
  if (
    value.includes('"') ||
    value.includes("\t") ||
    value.includes("\n") ||
    value.includes("\r")
  ) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
};

const formatTsvMatrix = (rows: CopiedCellEntry[][]): string =>
  rows
    .map((row) => row.map((cell) => formatTsvCell(cell.value)).join("\t"))
    .join("\n");

export const copySelectionAtom = atom(null, (get, set): string | null => {
  const activeRange = getActiveSelectionRange(get(selectionAtom));
  const activeSheetId = get(activeSheetIdAtom);
  if (!activeRange || !activeSheetId) return null;

  const visibleRowOrder = get(visibleRowOrderAtom);
  const columnOrder = get(columnOrderAtom);
  const activeConfigs = get(activeColumnConfigsAtom);
  const columnNames = get(columnNamesAtom);
  const rowStatuses = get(rowStatusesAtom);

  const { minRow, maxRow, minCol, maxCol } =
    normalizeSelectionBounds(activeRange);

  const targetRows = visibleRowOrder
    .slice(minRow, maxRow + 1)
    .filter(
      (rowId) => !isSubtotalRowId(rowId) && rowStatuses[rowId] !== "deleted",
    );

  const targetCols = columnOrder
    .slice(minCol, maxCol + 1)
    .filter((colId) => activeConfigs[colId]?.type !== "lookup");

  if (targetRows.length === 0 || targetCols.length === 0) {
    return null;
  }

  const rows: CopiedCellEntry[][] = targetRows.map((rowId) =>
    targetCols.map((colId) => ({
      value: get(cellFamily({ rowId, colId })),
      sourceColId: colId,
      sourceColName: columnNames[colId] ?? String(colId),
    })),
  );

  const tsvText = formatTsvMatrix(rows);

  set(internalClipboardAtom, {
    sourceSheetId: activeSheetId,
    sourceRange: {
      sheetId: activeSheetId,
      start: { row: minRow, col: minCol },
      end: { row: maxRow, col: maxCol },
    },
    rows,
    tsvText,
  });

  return tsvText;
});

export const clearCopyModeAtom = atom(null, (_get, set) => {
  set(internalClipboardAtom, null);
});

const collectPasteMismatches = ({
  sourceSheetId,
  activeSheetId,
  rows,
  bounds,
  visibleRowOrder,
  columnOrder,
  activeConfigs,
  columnNames,
}: {
  sourceSheetId: string;
  activeSheetId: string;
  rows: CopiedCellEntry[][];
  bounds: SelectionBounds;
  visibleRowOrder: RowId[];
  columnOrder: ColumnId[];
  activeConfigs: Record<ColumnId, ColumnConfig>;
  columnNames: Record<ColumnId, string>;
}): PasteColumnMismatch[] => {
  const { minRow, maxRow, minCol, maxCol } = bounds;
  const isSameSheet = sourceSheetId === activeSheetId;
  const isSingleValueToRange = isSingleValueFill(rows, bounds);

  const seen = new Set<string>();
  const mismatches: PasteColumnMismatch[] = [];

  const checkCellPair = (
    rowId: RowId | undefined,
    targetColId: ColumnId | undefined,
    sourceEntry: CopiedCellEntry | undefined,
  ) => {
    if (!rowId || !targetColId || !sourceEntry) return;
    if (!isCellEditable(activeConfigs[targetColId], rowId)) {
      return;
    }
    if (isSameSheet && sourceEntry.sourceColId === targetColId) {
      return;
    }
    const pairKey = `${sourceEntry.sourceColId}->${targetColId}`;
    if (seen.has(pairKey)) return;
    seen.add(pairKey);
    mismatches.push({
      sourceColId: sourceEntry.sourceColId,
      sourceColName: sourceEntry.sourceColName,
      targetColId,
      targetColName: columnNames[targetColId] ?? String(targetColId),
    });
  };

  if (isSingleValueToRange) {
    const sourceEntry = rows[0][0];
    const targetRows = visibleRowOrder.slice(minRow, maxRow + 1);
    const targetCols = columnOrder.slice(minCol, maxCol + 1);
    for (const rowId of targetRows) {
      for (const targetColId of targetCols) {
        checkCellPair(rowId, targetColId, sourceEntry);
      }
    }
    return mismatches;
  }

  const targetColIds = columnOrder
    .slice(minCol)
    .filter((colId) => activeConfigs[colId]?.type !== "lookup");
  const targetRows = visibleRowOrder.slice(minRow, minRow + rows.length);

  targetRows.forEach((rowId, rOffset) => {
    const sourceRow = rows[rOffset];
    if (!sourceRow) return;
    const colCount = Math.min(sourceRow.length, targetColIds.length);
    for (let cOffset = 0; cOffset < colCount; cOffset++) {
      checkCellPair(rowId, targetColIds[cOffset], sourceRow[cOffset]);
    }
  });

  return mismatches;
};

export const requestInternalPasteAtom = atom(null, (get, set) => {
  const clipboard = get(internalClipboardAtom);
  const activeRange = getActiveSelectionRange(get(selectionAtom));
  const activeSheetId = get(activeSheetIdAtom);
  if (!clipboard || !activeRange || !activeSheetId) return;

  const visibleRowOrder = get(visibleRowOrderAtom);
  const columnOrder = get(columnOrderAtom);
  const activeConfigs = get(activeColumnConfigsAtom);
  const columnNames = get(columnNamesAtom);
  const templates = get(sheetTemplatesAtom);

  const bounds = normalizeSelectionBounds(activeRange);

  const mismatches = collectPasteMismatches({
    sourceSheetId: clipboard.sourceSheetId,
    activeSheetId,
    rows: clipboard.rows,
    bounds,
    visibleRowOrder,
    columnOrder,
    activeConfigs,
    columnNames,
  });

  if (mismatches.length > 0) {
    set(pendingPasteConfirmationAtom, {
      rowsData: clipboard.rows,
      mismatches,
      isCrossSheet: clipboard.sourceSheetId !== activeSheetId,
      sourceSheetName:
        templates[clipboard.sourceSheetId]?.name ?? clipboard.sourceSheetId,
      targetSheetName: templates[activeSheetId]?.name ?? activeSheetId,
    });
    return;
  }

  applyPasteValues(
    get,
    set,
    clipboard.rows.map((row) => row.map((cell) => cell.value)),
  );
  set(internalClipboardAtom, null);
});

export const confirmPendingPasteAtom = atom(null, (get, set) => {
  const pending = get(pendingPasteConfirmationAtom);
  if (!pending) return;

  applyPasteValues(
    get,
    set,
    pending.rowsData.map((row) => row.map((cell) => cell.value)),
  );
  set(pendingPasteConfirmationAtom, null);
  set(internalClipboardAtom, null);
});

export const cancelPendingPasteAtom = atom(null, (_get, set) => {
  set(pendingPasteConfirmationAtom, null);
});

export type ApplyColumnBindingPayload = {
  targetColId: ColumnId;
  keyColName?: string;
  sourceSheetId: string;
  sourceKeyColId: ColumnId;
  selectedLookupCols: {
    sourceColId: ColumnId;
    headerName: string;
  }[];
  mode: PulldownMode;
};

export const applyColumnBindingAtom = atom(
  null,
  (get, set, payload: ApplyColumnBindingPayload) => {
    const {
      targetColId,
      keyColName,
      sourceSheetId,
      sourceKeyColId,
      selectedLookupCols,
      mode,
    } = payload;

    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const activeConfigs = get(activeColumnConfigsAtom);
    if (isColumnReadOnly(activeConfigs[targetColId])) {
      return;
    }

    const currentOrders = get(columnOrderAtom);
    const colConfigs = { ...(get(columnConfigsAtom)[activeSheetId] ?? {}) };

    // If targetColId already had previous lookup columns, remove them first
    const existingConfig = colConfigs[targetColId];
    let workingOrder = [...currentOrders];
    if (existingConfig && existingConfig.type === "pulldown") {
      const oldLookupColIds = new Set(
        existingConfig.pulldown.lookupColumns.map((l) => l.lookupColId),
      );
      workingOrder = workingOrder.filter((id) => !oldLookupColIds.has(id));
      for (const oldId of oldLookupColIds) {
        delete colConfigs[oldId];
      }
    }

    const targetIndex = workingOrder.indexOf(targetColId);
    if (targetIndex === -1) return;

    // Create new lookup columns
    const newLookupDefinitions: LookupColumnDefinition[] = [];
    const newLookupColIds: ColumnId[] = [];
    const newNames: Record<ColumnId, string> = {};

    if (keyColName) {
      newNames[targetColId] = keyColName;
    }

    for (const item of selectedLookupCols) {
      const newColId = createColumnId();
      newLookupColIds.push(newColId);
      newLookupDefinitions.push({
        lookupColId: newColId,
        sourceColId: item.sourceColId,
        sourceColName: item.headerName,
      });
      newNames[newColId] = item.headerName;

      colConfigs[newColId] = {
        type: "lookup",
        readOnly: true,
        lookup: {
          parentColId: targetColId,
          sourceSheetId,
          sourceColId: item.sourceColId,
        },
      };
    }

    colConfigs[targetColId] = {
      type: "pulldown",
      pulldown: {
        sourceSheetId,
        sourceKeyColId,
        lookupColumns: newLookupDefinitions,
        mode,
      },
    };

    // Insert lookup columns right after targetColId
    workingOrder.splice(targetIndex + 1, 0, ...newLookupColIds);

    set(columnOrderAtom, workingOrder);
    set(columnNamesAtom, (prev) => ({ ...prev, ...newNames }));
    set(columnConfigsAtom, {
      ...get(columnConfigsAtom),
      [activeSheetId]: colConfigs,
    });
    set(internalClipboardAtom, null);
  },
);

export const removeColumnBindingAtom = atom(
  null,
  (get, set, targetColId: ColumnId) => {
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const currentConfigs = { ...(get(columnConfigsAtom)[activeSheetId] ?? {}) };
    const config = currentConfigs[targetColId];
    if (!config || config.type !== "pulldown") return;

    const lookupColIds = new Set(
      config.pulldown.lookupColumns.map((l) => l.lookupColId),
    );

    delete currentConfigs[targetColId];
    for (const lookupId of lookupColIds) {
      delete currentConfigs[lookupId];
    }

    const currentOrder = get(columnOrderAtom);
    const newOrder = currentOrder.filter((id) => !lookupColIds.has(id));

    set(columnOrderAtom, newOrder);
    set(columnConfigsAtom, {
      ...get(columnConfigsAtom),
      [activeSheetId]: currentConfigs,
    });
    set(internalClipboardAtom, null);
  },
);

type ColumnGroup = {
  id: ColumnId;
  members: ColumnId[];
};

export const reorderColumnsWithFollowersAtom = atom(
  null,
  (
    get,
    set,
    { activeColId, overColId }: { activeColId: ColumnId; overColId: ColumnId },
  ) => {
    if (activeColId === overColId) return;
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const currentOrder = get(columnOrderAtom);
    const configs = get(columnConfigsAtom)[activeSheetId] ?? {};

    const activeConfig = configs[activeColId];
    // Lookup columns cannot be moved directly
    if (activeConfig?.type === "lookup") return;

    const groups: ColumnGroup[] = [];
    const handledLookupColIds = new Set<ColumnId>();

    for (const colId of currentOrder) {
      if (handledLookupColIds.has(colId)) {
        continue;
      }

      const config = configs[colId];
      if (config?.type === "pulldown") {
        const followers: ColumnId[] = [];
        for (const lookupDef of config.pulldown.lookupColumns) {
          if (currentOrder.includes(lookupDef.lookupColId)) {
            followers.push(lookupDef.lookupColId);
            handledLookupColIds.add(lookupDef.lookupColId);
          }
        }
        groups.push({
          id: colId,
          members: [colId, ...followers],
        });
      } else if (config?.type === "lookup") {
        // Fallback for orphaned lookup columns if parent is missing from currentOrder
        const parentColId = config.lookup.parentColId;
        if (!currentOrder.includes(parentColId)) {
          groups.push({
            id: colId,
            members: [colId],
          });
        }
      } else {
        groups.push({
          id: colId,
          members: [colId],
        });
      }
    }

    const activeGroupIndex = groups.findIndex((g) =>
      g.members.includes(activeColId),
    );
    const overGroupIndex = groups.findIndex((g) =>
      g.members.includes(overColId),
    );

    if (
      activeGroupIndex === -1 ||
      overGroupIndex === -1 ||
      activeGroupIndex === overGroupIndex
    ) {
      return;
    }

    const nextGroups = [...groups];
    const [movedGroup] = nextGroups.splice(activeGroupIndex, 1);
    nextGroups.splice(overGroupIndex, 0, movedGroup);

    const newOrder = nextGroups.flatMap((g) => g.members);
    set(columnOrderAtom, newOrder);
    set(internalClipboardAtom, null);
  },
);

export const setCellStatusAtom = atom(
  null,
  (
    get,
    set,
    {
      address,
      statusInfo,
    }: { address: CellAddress; statusInfo: CellStatusInfo },
  ) => {
    const key = `${address.rowId}-${address.colId}`;
    const customStatuses = get(cellCustomStatusesAtom);
    if (statusInfo.status === "none" && !statusInfo.message) {
      const next = { ...customStatuses };
      delete next[key];
      set(cellCustomStatusesAtom, next);
    } else {
      set(cellCustomStatusesAtom, {
        ...customStatuses,
        [key]: statusInfo,
      });
    }
  },
);

export const setCellValidationErrorsAtom = atom(
  null,
  (get, set, errors: Record<string, string>) => {
    const customStatuses = { ...get(cellCustomStatusesAtom) };
    for (const [key, message] of Object.entries(errors)) {
      if (message) {
        customStatuses[key] = { status: "error", message };
      } else if (customStatuses[key]?.status === "error") {
        delete customStatuses[key];
      }
    }
    set(cellCustomStatusesAtom, customStatuses);
  },
);

export const clearCellCustomStatusesAtom = atom(null, (_get, set) => {
  set(cellCustomStatusesAtom, {});
});

export const commitSheetEditsAtom = atom(null, (get, set) => {
  const activeSheetId = get(activeSheetIdAtom);
  if (!activeSheetId) return;

  const currentRowStatuses = get(rowStatusesAtom);
  const currentRowOrder = get(rowOrderAtom);

  // 1. 削除行を除外した新しい rowOrder を modifiedRowOrders に記録
  const nextRowOrder = currentRowOrder.filter(
    (id) => currentRowStatuses[id] !== "deleted",
  );
  set(modifiedRowOrdersAtom, {
    ...get(modifiedRowOrdersAtom),
    [activeSheetId]: nextRowOrder,
  });

  // 2. 編集差分をクリア
  set(cellEditsAtom, {});
  set(rowStatusesAtom, {});
  set(cellCustomStatusesAtom, {});
  set(asyncValidationErrorsAtom, {});
  set(touchedCellsAtom, new Set());
});

export const moveSelectionAtom = atom(
  null,
  (
    get,
    set,
    {
      deltaRow,
      deltaCol,
      extend = false,
    }: MoveDirection & { extend?: boolean },
  ) => {
    const visibleRowOrder = get(visibleRowOrderAtom);
    const columnOrder = get(columnOrderAtom);
    const rowCount = visibleRowOrder.length;
    const colCount = columnOrder.length;

    if (rowCount === 0 || colCount === 0) return;

    const active = getActiveSelectionRange(get(selectionAtom));
    if (!active) {
      set(selectionAtom, [
        {
          start: { row: 0, col: 0 },
          end: { row: 0, col: 0 },
        },
      ]);
      return;
    }

    if (extend) {
      const nextEndRow = Math.max(
        0,
        Math.min(rowCount - 1, active.end.row + deltaRow),
      );
      const nextEndCol = Math.max(
        0,
        Math.min(colCount - 1, active.end.col + deltaCol),
      );
      set(selectionAtom, [
        {
          start: active.start,
          end: { row: nextEndRow, col: nextEndCol },
        },
      ]);
    } else {
      const nextRow = Math.max(
        0,
        Math.min(rowCount - 1, active.start.row + deltaRow),
      );
      const nextCol = Math.max(
        0,
        Math.min(colCount - 1, active.start.col + deltaCol),
      );
      set(selectionAtom, [
        {
          start: { row: nextRow, col: nextCol },
          end: { row: nextRow, col: nextCol },
        },
      ]);
    }
  },
);

export const clearSelectedCellsAtom = atom(null, (get, set) => {
  const selection = get(selectionAtom);
  if (selection.length === 0) return;

  const visibleRowOrder = get(visibleRowOrderAtom);
  const columnOrder = get(columnOrderAtom);
  const configs = get(activeColumnConfigsAtom);
  const activeSheetId = get(activeSheetIdAtom);
  const baseValues = get(baseCellValuesAtom);
  const currentEdits = get(cellEditsAtom);
  const currentRowStatuses = get(rowStatusesAtom);

  let hasChanges = false;
  const nextEdits = { ...currentEdits };
  const nextRowStatuses = { ...currentRowStatuses };

  for (const range of selection) {
    const { minRow, maxRow, minCol, maxCol } = normalizeSelectionBounds(range);
    for (let r = minRow; r <= maxRow; r++) {
      const rowId = visibleRowOrder[r];
      if (!rowId || isSubtotalRowId(rowId)) continue;

      for (let c = minCol; c <= maxCol; c++) {
        const colId = columnOrder[c];
        if (!colId) continue;
        if (isColumnReadOnly(configs[colId])) continue;

        const baseValue = getCellBaseValue(
          get,
          rowId,
          colId,
          activeSheetId,
          baseValues,
        );
        if (
          applyCellEdit(nextEdits, nextRowStatuses, rowId, colId, baseValue, "")
        ) {
          hasChanges = true;
        }
      }
    }
  }

  if (hasChanges) {
    set(cellEditsAtom, nextEdits);
    set(rowStatusesAtom, nextRowStatuses);
  }
});

/**
 * 指定された行範囲（startRow 〜 endRow）の行全体（全列）を選択状態にする
 */
export const selectRowRangeAtom = atom(
  null,
  (get, set, { startRow, endRow }: { startRow: number; endRow: number }) => {
    const displayRowOrder = get(displayRowOrderAtom);
    const columnOrder = get(columnOrderAtom);
    if (displayRowOrder.length === 0 || columnOrder.length === 0) return;

    const clampedStart = Math.max(
      0,
      Math.min(displayRowOrder.length - 1, startRow),
    );
    const clampedEnd = Math.max(
      0,
      Math.min(displayRowOrder.length - 1, endRow),
    );

    set(selectionAtom, [
      {
        start: { row: clampedStart, col: 0 },
        end: { row: clampedEnd, col: columnOrder.length - 1 },
      },
    ]);
  },
);

/**
 * 選択範囲配列の末尾（アクティブ範囲）の終了行を拡張する
 */
export const extendActiveRowRangeAtom = atom(
  null,
  (get, set, { endRow }: { endRow: number }) => {
    const displayRowOrder = get(displayRowOrderAtom);
    const columnOrder = get(columnOrderAtom);
    const current = get(selectionAtom);
    const active = getActiveSelectionRange(current);
    if (!active || displayRowOrder.length === 0 || columnOrder.length === 0) {
      return;
    }

    const clampedEnd = Math.max(
      0,
      Math.min(displayRowOrder.length - 1, endRow),
    );
    set(selectionAtom, [
      ...current.slice(0, -1),
      {
        start: { row: active.start.row, col: 0 },
        end: { row: clampedEnd, col: columnOrder.length - 1 },
      },
    ]);
  },
);

const removeRowFromRange = (
  range: CellRange,
  rowIndex: number,
): CellRange[] => {
  const minR = Math.min(range.start.row, range.end.row);
  const maxR = Math.max(range.start.row, range.end.row);
  if (rowIndex < minR || rowIndex > maxR) return [range];
  if (minR === maxR) return [];

  const { start, end } = range;
  if (rowIndex === minR) {
    return [
      {
        start: { row: minR + 1, col: start.col },
        end: { row: maxR, col: end.col },
      },
    ];
  }
  if (rowIndex === maxR) {
    return [
      {
        start: { row: minR, col: start.col },
        end: { row: maxR - 1, col: end.col },
      },
    ];
  }
  return [
    {
      start: { row: minR, col: start.col },
      end: { row: rowIndex - 1, col: end.col },
    },
    {
      start: { row: rowIndex + 1, col: start.col },
      end: { row: maxR, col: end.col },
    },
  ];
};

/**
 * Ctrl/Cmd+クリックで行単位の個別選択をトグルする（追加時は true、解除時は false を返す）
 */
export const toggleRowSelectionAtom = atom(
  null,
  (
    get,
    set,
    { rowId, rowIndex }: { rowId: RowId; rowIndex: number },
  ): boolean => {
    if (isSubtotalRowId(rowId)) return false;
    const columnOrder = get(columnOrderAtom);
    if (columnOrder.length === 0) return false;

    const current = get(selectionAtom);
    const isCovered = current.some((range) => {
      const minR = Math.min(range.start.row, range.end.row);
      const maxR = Math.max(range.start.row, range.end.row);
      return rowIndex >= minR && rowIndex <= maxR;
    });

    if (isCovered) {
      set(
        selectionAtom,
        current.flatMap((range) => removeRowFromRange(range, rowIndex)),
      );
      return false;
    }

    const lastCol = Math.max(0, columnOrder.length - 1);
    set(selectionAtom, [
      ...current,
      {
        start: { row: rowIndex, col: 0 },
        end: { row: rowIndex, col: lastCol },
      },
    ]);
    return true;
  },
);

/**
 * 複数行・複数セルの選択を解除し、開始セルのみの単一選択へ戻す
 */
export const collapseSelectionToStartAtom = atom(null, (get, set) => {
  const active = getActiveSelectionRange(get(selectionAtom));
  if (!active) return;
  set(selectionAtom, [{ start: active.start, end: active.start }]);
});

/**
 * 表示中の全行（全列）を選択状態にする
 */
export const selectAllRowsAtom = atom(null, (get, set) => {
  const displayRowOrder = get(displayRowOrderAtom);
  const columnOrder = get(columnOrderAtom);
  if (displayRowOrder.length === 0 || columnOrder.length === 0) return;
  if (!displayRowOrder.some((id) => !isSubtotalRowId(id))) return;

  set(selectRowRangeAtom, {
    startRow: 0,
    endRow: displayRowOrder.length - 1,
  });
});
