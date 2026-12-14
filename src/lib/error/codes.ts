export const HTTP_STATUS = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  INTERNAL_SERVER_ERROR: 500,
} as const;

export const ERROR_CATEGORY = {
  AUTH: "auth",
  FORBIDDEN: "forbidden",
  NOT_FOUND: "notFound",
  VALIDATION: "validation",
  SERVER: "server",
  NETWORK: "network",
  EXPECTED: "expected",
  UNKNOWN: "unknown",
} as const;

export type ErrorCategory =
  (typeof ERROR_CATEGORY)[keyof typeof ERROR_CATEGORY];

/**
 * アプリケーション全体で一意なエラーコード定義 (Single Source of Truth)
 * 命名規則: DOMAIN_REASON
 */
export const ERROR_CODES = {
  // 共通・認証系
  AUTH_UNAUTHORIZED: {
    category: ERROR_CATEGORY.AUTH,
    status: HTTP_STATUS.UNAUTHORIZED,
  },
  AUTH_FORBIDDEN: {
    category: ERROR_CATEGORY.FORBIDDEN,
    status: HTTP_STATUS.FORBIDDEN,
  },
  // 汎用リソース・リクエスト系
  BAD_REQUEST: {
    category: ERROR_CATEGORY.EXPECTED,
    status: HTTP_STATUS.BAD_REQUEST,
  },
  RESOURCE_NOT_FOUND: {
    category: ERROR_CATEGORY.NOT_FOUND,
    status: HTTP_STATUS.NOT_FOUND,
  },
  CONFLICT: {
    category: ERROR_CATEGORY.EXPECTED,
    status: HTTP_STATUS.CONFLICT,
  },
  VALIDATION_FAILED: {
    category: ERROR_CATEGORY.VALIDATION,
    status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
  },
  // 機能ドメイン系
  SHEET_NOT_FOUND: {
    category: ERROR_CATEGORY.NOT_FOUND,
    status: HTTP_STATUS.NOT_FOUND,
  },
  EXPORT_FAILED: {
    category: ERROR_CATEGORY.EXPECTED,
    status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  },
} as const satisfies Record<
  string,
  { category: ErrorCategory; status: number }
>;

export type ErrorCode = keyof typeof ERROR_CODES;
