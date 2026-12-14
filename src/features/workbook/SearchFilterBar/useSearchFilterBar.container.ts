import { useAtomValue, useSetAtom, useStore } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { useAccessLog } from "@/lib/analytics/useAccessLog";
import {
  activeColumnConfigsAtom,
  activeColumnFiltersAtom,
  activeSheetIdAtom,
  applySearchFiltersAtom,
  areRequiredFiltersSatisfiedAtom,
  type ColumnId,
  cellEditsAtom,
  clearColumnFilterAtom,
  clearSearchFiltersAtom,
  columnUniqueValuesFamily,
  referencedSheetsDataAtom,
  sheetTemplatesAtom,
} from "../stores";
import { filterBarMessages } from "./i18n";
import type {
  FilterChipItem,
  FilterFieldOption,
  SearchFilterBarPresenterProps,
  SearchFilterFieldModel,
} from "./SearchFilterBar.presenter";

export type UseSearchFilterBarResult = SearchFilterBarPresenterProps;

const areStringArraysEqual = (a: string[], b: string[]): boolean => {
  if (a.length !== b.length) return false;
  return a.every((val, idx) => val === b[idx]);
};

export const useSearchFilterBar = (): UseSearchFilterBarResult => {
  const { t } = useI18n(filterBarMessages);
  const { track } = useAccessLog();
  const store = useStore();
  const activeSheetId = useAtomValue(activeSheetIdAtom);
  const templates = useAtomValue(sheetTemplatesAtom);
  const template = activeSheetId ? templates[activeSheetId] : undefined;

  const [isOpen, setIsOpen] = useState(true);
  const [draftBySheet, setDraftBySheet] = useState<
    Record<string, Record<string, string[]>>
  >({});

  const filters = useAtomValue(activeColumnFiltersAtom);
  const areRequiredFiltersSatisfied = useAtomValue(
    areRequiredFiltersSatisfiedAtom,
  );
  const applySearchFilters = useSetAtom(applySearchFiltersAtom);
  const clearSearchFilters = useSetAtom(clearSearchFiltersAtom);
  const clearColumnFilter = useSetAtom(clearColumnFilterAtom);

  const configs = useAtomValue(activeColumnConfigsAtom);
  const referencedSheets = useAtomValue(referencedSheetsDataAtom);
  const cellEdits = useAtomValue(cellEditsAtom);

  const filterDefs = template?.filters;
  const hasFilters = Boolean(filterDefs && filterDefs.length > 0);
  const managedFields = useMemo(
    () => (filterDefs ? filterDefs.map((def) => def.field) : []),
    [filterDefs],
  );

  // 外部（ColumnHeader 等）から activeColumnFiltersAtom が変更された場合にドラフトを追従させる
  const prevAppliedRef = useRef<{
    sheetId: string | null;
    filters: typeof filters;
  }>({ sheetId: activeSheetId, filters });

  useEffect(() => {
    const prev = prevAppliedRef.current;
    prevAppliedRef.current = { sheetId: activeSheetId, filters };

    if (!activeSheetId || !filterDefs || prev.sheetId !== activeSheetId) {
      return;
    }

    const changedFields = filterDefs
      .map((def) => def.field)
      .filter((field) => {
        const colId = field as ColumnId;
        const prevVals = prev.filters[colId]?.selectedValues ?? [];
        const nextVals = filters[colId]?.selectedValues ?? [];
        return !areStringArraysEqual(prevVals, nextVals);
      });

    if (changedFields.length === 0) return;

    setDraftBySheet((curr) => {
      const sheetDraft = curr[activeSheetId];
      if (!sheetDraft) return curr;
      const nextSheetDraft = { ...sheetDraft };
      for (const field of changedFields) {
        const nextVals = filters[field as ColumnId]?.selectedValues ?? [];
        nextSheetDraft[field] = nextVals;
      }
      return { ...curr, [activeSheetId]: nextSheetDraft };
    });
  }, [activeSheetId, filterDefs, filters]);

  // 現在のシートの有効なドラフト値（未編集フィールドは適用済みフィルタからフォールバック）
  const currentDraft = useMemo(() => {
    const result: Record<string, string[]> = {};
    if (!filterDefs) return result;
    const sheetDraft = activeSheetId ? draftBySheet[activeSheetId] : undefined;
    for (const def of filterDefs) {
      if (sheetDraft && def.field in sheetDraft) {
        result[def.field] = sheetDraft[def.field];
      } else {
        result[def.field] =
          filters[def.field as ColumnId]?.selectedValues ?? [];
      }
    }
    return result;
  }, [activeSheetId, draftBySheet, filterDefs, filters]);

  const activeFilterCount = useMemo(() => {
    if (!filterDefs) return 0;
    return filterDefs.filter((def) => {
      const colFilter = filters[def.field as ColumnId];
      return colFilter && colFilter.selectedValues.length > 0;
    }).length;
  }, [filterDefs, filters]);

  // 選択肢リストの構築（リレーション連動はドラフト値を参照し、適用前に子選択肢を絞り込む）
  const buildOptionsForFields = useCallback(
    (selectedMap: Record<string, string[]>) => {
      if (!filterDefs || !template) return [];

      return filterDefs.map((def) => {
        const colDef = template.columns.find((c) => c.field === def.field);
        const label = def.label ?? colDef?.headerName ?? def.field;
        const colId = def.field as ColumnId;
        const config = configs[colId];
        const currentSelected = selectedMap[def.field] ?? [];

        let options: FilterFieldOption[] = [];

        if (config?.type === "pulldown") {
          const { sourceSheetId, sourceKeyColId, lookupColumns, relation } =
            config.pulldown;
          const masterSheet = referencedSheets[sourceSheetId];

          if (masterSheet) {
            let parentValue: string | undefined;
            if (relation?.parentColId) {
              const parentSelected = selectedMap[relation.parentColId];
              if (parentSelected && parentSelected.length > 0) {
                parentValue = parentSelected[0];
              }
            }

            const seen = new Set<string>();
            for (const rId of masterSheet.rows) {
              if (parentValue !== undefined && relation?.sourceFilterColId) {
                const relKey = `${rId}-${relation.sourceFilterColId}`;
                const relVal =
                  relKey in cellEdits
                    ? cellEdits[relKey]
                    : (masterSheet.values[relKey] ?? "");
                if (relVal !== parentValue) {
                  continue;
                }
              }

              const key = `${rId}-${sourceKeyColId}`;
              const keyVal =
                key in cellEdits
                  ? cellEdits[key]
                  : (masterSheet.values[key] ?? "");
              if (!keyVal || seen.has(keyVal)) continue;
              seen.add(keyVal);

              const labels = lookupColumns
                .map((l) => {
                  const lKey = `${rId}-${l.sourceColId}`;
                  return lKey in cellEdits
                    ? cellEdits[lKey]
                    : (masterSheet.values[lKey] ?? "");
                })
                .filter(Boolean)
                .join(" - ");

              options.push({
                value: keyVal,
                label: labels ? `${keyVal}: ${labels}` : keyVal,
              });
            }
          }
        } else {
          const uniqueValues = store.get(columnUniqueValuesFamily(colId));
          options = uniqueValues.map((v) => ({
            value: v,
            label: v === "" ? t("allOption") : v,
          }));
        }

        return {
          field: def.field,
          label,
          required: Boolean(def.required),
          selectionType: def.selectionType,
          options,
          selectedValues: currentSelected,
        };
      });
    },
    [filterDefs, template, configs, referencedSheets, cellEdits, store, t],
  );

  const fields: SearchFilterFieldModel[] = useMemo(
    () => buildOptionsForFields(currentDraft),
    [buildOptionsForFields, currentDraft],
  );

  const appliedFields: SearchFilterFieldModel[] = useMemo(() => {
    if (!filterDefs) return [];
    const appliedMap: Record<string, string[]> = {};
    for (const def of filterDefs) {
      appliedMap[def.field] =
        filters[def.field as ColumnId]?.selectedValues ?? [];
    }
    return buildOptionsForFields(appliedMap);
  }, [buildOptionsForFields, filterDefs, filters]);

  const chips: FilterChipItem[] = useMemo(() => {
    return appliedFields
      .filter((f) => f.selectedValues.length > 0)
      .map((f) => {
        let valueSummary = "";
        if (f.selectionType === "single") {
          const opt = f.options.find((o) => o.value === f.selectedValues[0]);
          valueSummary = opt ? opt.label : f.selectedValues[0];
        } else if (f.selectedValues.length <= 2) {
          valueSummary = f.selectedValues
            .map((v) => f.options.find((o) => o.value === v)?.label ?? v)
            .join(", ");
        } else {
          valueSummary = t("multiSelectSummary", {
            count: f.selectedValues.length,
          });
        }
        return {
          field: f.field,
          label: f.label,
          valueSummary,
          canRemove: !f.required,
        };
      });
  }, [appliedFields, t]);

  const isDraftRequiredSatisfied = useMemo(
    () => fields.every((f) => !f.required || f.selectedValues.length > 0),
    [fields],
  );

  const hasPendingChanges = useMemo(() => {
    if (!filterDefs) return false;
    return filterDefs.some((def) => {
      const draftVals = currentDraft[def.field] ?? [];
      const appliedVals = filters[def.field as ColumnId]?.selectedValues ?? [];
      return !areStringArraysEqual(draftVals, appliedVals);
    });
  }, [currentDraft, filterDefs, filters]);

  const canApply =
    isDraftRequiredSatisfied &&
    (hasPendingChanges || !areRequiredFiltersSatisfied);

  const hasClearableFilters =
    activeFilterCount > 0 || fields.some((f) => f.selectedValues.length > 0);

  const updateDraftField = useCallback(
    (field: string, values: string[]) => {
      if (!activeSheetId || !filterDefs) return;

      setDraftBySheet((prev) => {
        const baseDraft: Record<string, string[]> = {};
        const existing = prev[activeSheetId];
        for (const def of filterDefs) {
          baseDraft[def.field] =
            existing && def.field in existing
              ? existing[def.field]
              : (filters[def.field as ColumnId]?.selectedValues ?? []);
        }
        baseDraft[field] = values;

        // 親フィールドが変更された場合、連動する子フィールドの選択をクリア
        for (const def of filterDefs) {
          const colConfig = configs[def.field as ColumnId];
          if (
            colConfig?.type === "pulldown" &&
            colConfig.pulldown.relation?.parentColId === field
          ) {
            baseDraft[def.field] = [];
          }
        }

        return {
          ...prev,
          [activeSheetId]: baseDraft,
        };
      });
    },
    [activeSheetId, configs, filterDefs, filters],
  );

  const handleToggleOpen = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const handleApply = useCallback(() => {
    if (!activeSheetId || !canApply) return;
    applySearchFilters({
      managedFields,
      values: currentDraft,
    });
    for (const field of managedFields) {
      const count = currentDraft[field]?.length ?? 0;
      if (count > 0) {
        track("workbook/filter/apply", {
          sheetId: activeSheetId,
          columnId: field,
          selectedCount: count,
        });
      }
    }
  }, [
    activeSheetId,
    applySearchFilters,
    canApply,
    currentDraft,
    managedFields,
    track,
  ]);

  const handleClearAll = useCallback(() => {
    if (!activeSheetId || !filterDefs) return;
    const emptyDraft: Record<string, string[]> = {};
    for (const def of filterDefs) {
      emptyDraft[def.field] = [];
    }
    setDraftBySheet((prev) => ({
      ...prev,
      [activeSheetId]: emptyDraft,
    }));
    clearSearchFilters(managedFields);
    track("workbook/filter/clear", { sheetId: activeSheetId });
  }, [activeSheetId, clearSearchFilters, filterDefs, managedFields, track]);

  const handleRemoveChip = useCallback(
    (field: string) => {
      if (!activeSheetId) return;
      updateDraftField(field, []);
      clearColumnFilter(field as ColumnId);
      track("workbook/filter/clear", {
        sheetId: activeSheetId,
        columnId: field,
      });
    },
    [activeSheetId, clearColumnFilter, track, updateDraftField],
  );

  const handleChangeSingle = useCallback(
    (field: string, value: string) => {
      if (!value || value === "__all__") {
        updateDraftField(field, []);
      } else {
        updateDraftField(field, [value]);
      }
    },
    [updateDraftField],
  );

  const handleChangeMultiple = useCallback(
    (field: string, values: string[]) => {
      updateDraftField(field, values);
    },
    [updateDraftField],
  );

  return {
    hasFilters,
    isOpen,
    activeFilterCount,
    areRequiredFiltersSatisfied,
    canApply,
    hasClearableFilters,
    chips,
    fields,
    onToggleOpen: handleToggleOpen,
    onApply: handleApply,
    onClearAll: handleClearAll,
    onRemoveChip: handleRemoveChip,
    onChangeSingle: handleChangeSingle,
    onChangeMultiple: handleChangeMultiple,
  };
};
