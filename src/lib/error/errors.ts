import {
  ERROR_CATEGORY,
  ERROR_CODES,
  type ErrorCategory,
  type ErrorCode,
  HTTP_STATUS,
} from "./codes";

/**
 * HTTP API レスポンスエラー（Client / Server 両用）
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public statusText: string,
    public data?: unknown,
  ) {
    super(`API Error ${status} (${statusText})`);
    this.name = "ApiError";
  }
}

/**
 * 業務ロジック・入力不備・権限・リソース不在など「想定内」のエラーを表すクラス。
 * 外部エラー監視（Datadog 等）への送信対象外として扱われます。
 */
export class ExpectedError extends Error {
  readonly code: ErrorCode;
  readonly category: ErrorCategory;
  readonly status: number;

  constructor(code: ErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = "ExpectedError";
    this.code = code;
    this.category = ERROR_CODES[code].category;
    this.status = ERROR_CODES[code].status;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const extractApiErrorMessage = (data: unknown): string | undefined => {
  if (typeof data === "string" && data.trim().length > 0) {
    return data;
  }
  if (!isRecord(data)) return undefined;
  if (typeof data.error === "string" && data.error.trim().length > 0) {
    return data.error;
  }
  if (typeof data.message === "string" && data.message.trim().length > 0) {
    return data.message;
  }
  return undefined;
};

const extractApiErrorCode = (data: unknown): ErrorCode | undefined => {
  if (!isRecord(data) || typeof data.code !== "string") return undefined;
  return data.code in ERROR_CODES ? (data.code as ErrorCode) : undefined;
};

const isNetworkError = (error: unknown): boolean => {
  if (!(error instanceof TypeError)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("fetch") ||
    msg.includes("network") ||
    msg.includes("failed to load")
  );
};

const STATUS_TO_CATEGORY: Record<number, ErrorCategory> = {
  [HTTP_STATUS.UNAUTHORIZED]: ERROR_CATEGORY.AUTH,
  [HTTP_STATUS.FORBIDDEN]: ERROR_CATEGORY.FORBIDDEN,
  [HTTP_STATUS.NOT_FOUND]: ERROR_CATEGORY.NOT_FOUND,
  [HTTP_STATUS.UNPROCESSABLE_ENTITY]: ERROR_CATEGORY.VALIDATION,
};

const categoryFromStatus = (status: number): ErrorCategory => {
  const mapped = STATUS_TO_CATEGORY[status];
  if (mapped) return mapped;
  if (
    status >= HTTP_STATUS.BAD_REQUEST &&
    status < HTTP_STATUS.INTERNAL_SERVER_ERROR
  ) {
    return ERROR_CATEGORY.EXPECTED;
  }
  if (status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    return ERROR_CATEGORY.SERVER;
  }
  return ERROR_CATEGORY.UNKNOWN;
};

/**
 * 外部エラー監視（Datadog 等）に送るべきでない「想定内エラー」かを判定します。
 */
export const isExpectedError = (error: unknown): boolean => {
  if (error instanceof ExpectedError) return true;
  if (error instanceof ApiError) {
    return error.status >= 400 && error.status < 500;
  }
  return false;
};

export type ClassifiedError = {
  category: ErrorCategory;
  isExpected: boolean;
  code?: ErrorCode;
  status?: number;
  message?: string;
};

/**
 * 捕捉したエラーを UI 表示・分岐向けに分類します。
 */
export const classifyError = (error: unknown): ClassifiedError => {
  if (error instanceof ExpectedError) {
    return {
      category: error.category,
      isExpected: true,
      code: error.code,
      status: error.status,
      message: error.message,
    };
  }

  if (error instanceof ApiError) {
    const code = extractApiErrorCode(error.data);
    const category = code
      ? ERROR_CODES[code].category
      : categoryFromStatus(error.status);
    return {
      category,
      isExpected: isExpectedError(error),
      code,
      status: error.status,
      message: extractApiErrorMessage(error.data) ?? error.message,
    };
  }

  if (isNetworkError(error)) {
    return {
      category: ERROR_CATEGORY.NETWORK,
      isExpected: false,
      message: error instanceof Error ? error.message : undefined,
    };
  }

  if (error instanceof Error) {
    return {
      category: ERROR_CATEGORY.UNKNOWN,
      isExpected: false,
      message: error.message,
    };
  }

  return {
    category: ERROR_CATEGORY.UNKNOWN,
    isExpected: false,
    message: typeof error === "string" ? error : undefined,
  };
};
