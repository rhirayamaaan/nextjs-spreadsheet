import { atom } from "jotai";
import { atomFamily } from "jotai-family";
import { baseCellValuesAtom } from "./base";
import { activeColumnConfigsAtom, getLookupValue } from "./binding";
import { columnOrderAtom, rowOrderAtom } from "./derived";
import { cellEditsAtom, rowStatusesAtom } from "./edit";
import { sheetTemplatesAtom } from "./templates";
import type { ColumnFilter, ColumnId, RowId } from "./types";
import { activeSheetIdAtom, internalClipboardAtom } from "./ui";

// sheetId -> Record<ColumnId, ColumnFilter>
export const columnFiltersAtom = atom<
  Record<string, Record<ColumnId, ColumnFilter>>
>({});

export const activeColumnFiltersAtom = atom(
  (get) => {
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return {} as Record<ColumnId, ColumnFilter>;
    const filters = get(columnFiltersAtom);
    return filters[activeSheetId] ?? ({} as Record<ColumnId, ColumnFilter>);
  },
  (
    get,
    set,
    newFilters:
      | Record<ColumnId, ColumnFilter>
      | ((
          prev: Record<ColumnId, ColumnFilter>,
        ) => Record<ColumnId, ColumnFilter>),
  ) => {
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const currentFilters = get(activeColumnFiltersAtom);
    const nextFilters =
      typeof newFilters === "function"
        ? newFilters(currentFilters)
        : newFilters;

    const allFilters = get(columnFiltersAtom);
    set(columnFiltersAtom, {
      ...allFilters,
      [activeSheetId]: nextFilters,
    });
  },
);

export const activeColumnFilterFamily = atomFamily(
  (colId: ColumnId) =>
    atom((get) => {
      const filters = get(activeColumnFiltersAtom);
      return filters[colId];
    }),
  (a, b) => a === b,
);

// 特定の列に存在するユニークな値の一覧を抽出する selector
export const columnUniqueValuesFamily = atomFamily(
  (colId: ColumnId) =>
    atom((get) => {
      const rowOrder = get(rowOrderAtom);
      const edits = get(cellEditsAtom);
      const baseValues = get(baseCellValuesAtom);
      const configs = get(activeColumnConfigsAtom);
      const config = configs[colId];

      const valueSet = new Set<string>();

      for (const rowId of rowOrder) {
        if (config && config.type === "lookup") {
          const val = getLookupValue(
            get,
            { rowId, colId },
            config.lookup,
            baseValues,
          );
          valueSet.add(val);
        } else {
          const key = `${rowId}-${colId}`;
          const val = key in edits ? edits[key] : (baseValues[key] ?? "");
          valueSet.add(val);
        }
      }

      // 空白文字列も含め、ソートして返す
      const values = Array.from(valueSet);
      return values.sort((a, b) => {
        if (a === "") return 1;
        if (b === "") return -1;
        return a.localeCompare(b, undefined, {
          numeric: true,
          sensitivity: "base",
        });
      });
    }),
  (a, b) => a === b,
);

// フィルター適用後の表示行一覧
export const visibleRowOrderAtom = atom<RowId[]>((get) => {
  const rowOrder = get(rowOrderAtom);
  const filters = get(activeColumnFiltersAtom);

  const activeColFilterEntries = Object.entries(filters).filter(
    ([, filter]) => filter && Array.isArray(filter.selectedValues),
  ) as [ColumnId, ColumnFilter][];

  if (activeColFilterEntries.length === 0) {
    return rowOrder;
  }

  const edits = get(cellEditsAtom);
  const baseValues = get(baseCellValuesAtom);
  const configs = get(activeColumnConfigsAtom);
  const rowStatuses = get(rowStatusesAtom);

  return rowOrder.filter((rowId) => {
    // 編集中の行（新規追加・変更行）は作業中のため無条件に表示
    const status = rowStatuses[rowId];
    if (status === "added" || status === "edited") {
      return true;
    }

    return activeColFilterEntries.every(([colId, filter]) => {
      const config = configs[colId];
      const cellValue =
        config && config.type === "lookup"
          ? getLookupValue(get, { rowId, colId }, config.lookup, baseValues)
          : (edits[`${rowId}-${colId}`] ??
            baseValues[`${rowId}-${colId}`] ??
            "");

      return filter.selectedValues.includes(cellValue);
    });
  });
});

/**
 * フィルター適用後かつ編集値・ルックアップ解決済みの表示中レコード配列を生成する selector
 */
export const visibleRecordsAtom = atom<Record<string, string>[]>((get) => {
  const visibleRowIds = get(visibleRowOrderAtom);
  const colOrder = get(columnOrderAtom);
  const configs = get(activeColumnConfigsAtom);
  const edits = get(cellEditsAtom);
  const baseValues = get(baseCellValuesAtom);

  return visibleRowIds.map((rowId) => {
    const record: Record<string, string> = {};
    for (const colId of colOrder) {
      const config = configs[colId];
      if (config && config.type === "lookup") {
        record[colId] = getLookupValue(
          get,
          { rowId, colId },
          config.lookup,
          baseValues,
        );
      } else {
        const key = `${rowId}-${colId}`;
        record[colId] = key in edits ? edits[key] : (baseValues[key] ?? "");
      }
    }
    return record;
  });
});

export const setColumnFilterAtom = atom(
  null,
  (
    get,
    set,
    { colId, selectedValues }: { colId: ColumnId; selectedValues: string[] },
  ) => {
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const currentFilters = get(activeColumnFiltersAtom);
    set(activeColumnFiltersAtom, {
      ...currentFilters,
      [colId]: { selectedValues },
    });
    set(internalClipboardAtom, null);
  },
);

export const clearColumnFilterAtom = atom(null, (get, set, colId: ColumnId) => {
  const activeSheetId = get(activeSheetIdAtom);
  if (!activeSheetId) return;

  const currentFilters = { ...get(activeColumnFiltersAtom) };
  delete currentFilters[colId];
  set(activeColumnFiltersAtom, currentFilters);
  set(internalClipboardAtom, null);
});

export const clearAllFiltersAtom = atom(null, (get, set) => {
  const activeSheetId = get(activeSheetIdAtom);
  if (!activeSheetId) return;

  set(activeColumnFiltersAtom, {});
  set(internalClipboardAtom, null);
});

/**
 * アクティブシートの必須検索条件がすべて適用されているかを判定する selector
 */
export const areRequiredFiltersSatisfiedAtom = atom<boolean>((get) => {
  const activeSheetId = get(activeSheetIdAtom);
  if (!activeSheetId) return true;

  const templates = get(sheetTemplatesAtom);
  const template = templates[activeSheetId];
  const requiredFilters = template?.filters?.filter((f) => f.required);
  if (!requiredFilters || requiredFilters.length === 0) {
    return true;
  }

  const activeFilters = get(activeColumnFiltersAtom);
  return requiredFilters.every((def) => {
    const colFilter = activeFilters[def.field as ColumnId];
    return Boolean(colFilter && colFilter.selectedValues.length > 0);
  });
});

/**
 * SearchFilterBar が管理する検索条件を一括で適用する action
 */
export const applySearchFiltersAtom = atom(
  null,
  (
    get,
    set,
    {
      managedFields,
      values,
    }: {
      managedFields: string[];
      values: Record<string, string[]>;
    },
  ) => {
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const nextFilters = { ...get(activeColumnFiltersAtom) };
    for (const field of managedFields) {
      const colId = field as ColumnId;
      const selected = values[field];
      if (selected && selected.length > 0) {
        nextFilters[colId] = { selectedValues: selected };
      } else {
        delete nextFilters[colId];
      }
    }

    set(activeColumnFiltersAtom, nextFilters);
    set(internalClipboardAtom, null);
  },
);

/**
 * SearchFilterBar が管理する検索条件を一括でクリアする action
 */
export const clearSearchFiltersAtom = atom(
  null,
  (get, set, managedFields: string[]) => {
    const activeSheetId = get(activeSheetIdAtom);
    if (!activeSheetId) return;

    const nextFilters = { ...get(activeColumnFiltersAtom) };
    for (const field of managedFields) {
      delete nextFilters[field as ColumnId];
    }

    set(activeColumnFiltersAtom, nextFilters);
    set(internalClipboardAtom, null);
  },
);
