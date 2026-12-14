export const locales = ["ja", "en"] as const;

export const commonMessages = {
  ja: {
    ok: "OK",
    cancel: "キャンセル",
    categoryOther: "その他",

    // バリデーション共通メッセージ
    validationRequired: "入力必須項目です",
    validationNumber: "数値を入力してください",
    validationString: "文字列を入力してください",
    validationAlphanumeric: "半角英数字で入力してください",
    validationAlpha: "半角英字で入力してください",
    validationNumeric: "半角数字で入力してください",
    validationMaxLength: "{length}文字以内で入力してください",
    validationMinLength: "{length}文字以上で入力してください",
    validationReference: "マスタに存在しない値です",
    validationReferenceRelation: "{parent}に{target}がありません",
    validationDatetime: "{format}の形式で正しい日付を入力してください",
    validationUnique: "値が重複しています",
    validationInvalid: "入力値が不正です",

    // エラーハンドリング共通メッセージ
    errorTitleDefault: "エラーが発生しました",
    errorTitleAuth: "セッションの有効期限が切れました",
    errorTitleForbidden: "アクセス権限がありません",
    errorTitleNotFound: "データが見つかりません",
    errorTitleNetwork: "ネットワークエラー",
    errorTitleServer: "サーバーエラー",
    errorDescriptionDefault:
      "予期せぬエラーが発生しました。時間をおいて再度お試しください。",
    errorDescriptionAuth:
      "認証状態が確認できませんでした。再度ログインしてください。",
    errorDescriptionForbidden:
      "この操作またはデータを表示する権限がありません。",
    errorDescriptionNotFound:
      "指定されたデータが存在しないか、削除された可能性があります。",
    errorDescriptionNetwork:
      "通信に失敗しました。ネットワーク接続をご確認のうえ再度お試しください。",
    errorDescriptionServer:
      "サーバーで問題が発生しました。しばらく待ってから再度お試しください。",
    errorRetry: "再試行",
    errorLogin: "再ログイン",
    errorReload: "ページを再読み込み",
  },
  en: {
    ok: "OK",
    cancel: "Cancel",
    categoryOther: "Other",

    // Validation common messages
    validationRequired: "This field is required",
    validationNumber: "Please enter a valid number",
    validationString: "Please enter a string",
    validationAlphanumeric: "Please enter alphanumeric characters",
    validationAlpha: "Please enter alphabetic characters",
    validationNumeric: "Please enter digits only",
    validationMaxLength: "Must be at most {length} characters",
    validationMinLength: "Must be at least {length} characters",
    validationReference: "Value does not exist in master data",
    validationReferenceRelation: "{target} does not exist in {parent}",
    validationDatetime: "Please enter a valid date in {format} format",
    validationUnique: "Value must be unique",
    validationInvalid: "Invalid value",

    // Error handling common messages
    errorTitleDefault: "An error occurred",
    errorTitleAuth: "Session expired",
    errorTitleForbidden: "Access denied",
    errorTitleNotFound: "Data not found",
    errorTitleNetwork: "Network error",
    errorTitleServer: "Server error",
    errorDescriptionDefault:
      "An unexpected error occurred. Please try again later.",
    errorDescriptionAuth:
      "Your session could not be verified. Please log in again.",
    errorDescriptionForbidden:
      "You do not have permission to perform this action or view this data.",
    errorDescriptionNotFound:
      "The requested data does not exist or may have been deleted.",
    errorDescriptionNetwork:
      "Connection failed. Please check your network and try again.",
    errorDescriptionServer:
      "A server error occurred. Please wait a moment and try again.",
    errorRetry: "Retry",
    errorLogin: "Log in again",
    errorReload: "Reload page",
  },
} as const;
