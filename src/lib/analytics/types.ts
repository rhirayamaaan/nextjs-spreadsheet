import type { Locale } from "@/i18n/types";

/**
 * 共通コンテキスト情報（全ログに自動付与されるメタデータ）
 */
export type AccessLogContext = {
  path?: string;
  sheetId?: string | null;
  locale?: Locale;
};

/**
 * イベント ID ごとのペイロード仕様定義（Single Source of Truth）
 * 新しいログイベントを追加する場合はここに ID と Payload 型を定義する。
 */
export type AccessLogEventMap = {
  // 汎用イベント（common スコープ）
  "common/page/view": { path: string; search?: string };
  "common/locale/change": { from: Locale; to: Locale };

  // Workbook View 系
  "workbook/sheet/view": {
    sheetId: string;
    viewMode: "editor" | "pdf-preview";
  };

  // Workbook Toolbar 系
  "workbook/toolbar/save": {
    sheetId: string | null;
    editedRowCount: number;
  };
  "workbook/toolbar/export_excel": { sheetId: string | null };
  "workbook/toolbar/preview_pdf": { sheetId: string | null };
  "workbook/toolbar/preview_report_pdf": { sheetId: string | null };
  "workbook/toolbar/mode_change": {
    sheetId: string | null;
    mode: "edit" | "inquiry";
  };
  "workbook/menu/open": { sheetId: string | null };

  // Workbook 検索・フィルタ系
  "workbook/filter/apply": {
    sheetId: string | null;
    columnId: string;
    selectedCount: number;
  };
  "workbook/filter/clear": {
    sheetId: string | null;
    columnId?: string;
  };
};

export type AccessLogEventId = keyof AccessLogEventMap;

export type AccessLogPayload<T extends AccessLogEventId> = AccessLogEventMap[T];

/**
 * Payload が undefined / void を許容するイベントは第2引数を省略可能にする
 */
export type TrackArgs<T extends AccessLogEventId> =
  undefined extends AccessLogEventMap[T]
    ? [payload?: AccessLogEventMap[T]]
    : [payload: AccessLogEventMap[T]];

export type AccessLogEntry<T extends AccessLogEventId = AccessLogEventId> = {
  id: T;
  payload: AccessLogPayload<T>;
  context: AccessLogContext;
  timestamp: string;
};

export type LogTransport = {
  send: (entry: AccessLogEntry) => void | Promise<void>;
};
