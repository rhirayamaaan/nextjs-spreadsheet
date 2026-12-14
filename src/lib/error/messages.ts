import type { commonMessages } from "@/i18n/common";
import { ERROR_CATEGORY, type ErrorCategory } from "./codes";

export type ErrorMessageKey = keyof (typeof commonMessages)["ja"];

export const ERROR_MESSAGE_KEYS_BY_CATEGORY: Record<
  ErrorCategory,
  { titleKey: ErrorMessageKey; descriptionKey: ErrorMessageKey }
> = {
  [ERROR_CATEGORY.AUTH]: {
    titleKey: "errorTitleAuth",
    descriptionKey: "errorDescriptionAuth",
  },
  [ERROR_CATEGORY.FORBIDDEN]: {
    titleKey: "errorTitleForbidden",
    descriptionKey: "errorDescriptionForbidden",
  },
  [ERROR_CATEGORY.NOT_FOUND]: {
    titleKey: "errorTitleNotFound",
    descriptionKey: "errorDescriptionNotFound",
  },
  [ERROR_CATEGORY.NETWORK]: {
    titleKey: "errorTitleNetwork",
    descriptionKey: "errorDescriptionNetwork",
  },
  [ERROR_CATEGORY.SERVER]: {
    titleKey: "errorTitleServer",
    descriptionKey: "errorDescriptionServer",
  },
  [ERROR_CATEGORY.VALIDATION]: {
    titleKey: "errorTitleDefault",
    descriptionKey: "errorDescriptionDefault",
  },
  [ERROR_CATEGORY.EXPECTED]: {
    titleKey: "errorTitleDefault",
    descriptionKey: "errorDescriptionDefault",
  },
  [ERROR_CATEGORY.UNKNOWN]: {
    titleKey: "errorTitleDefault",
    descriptionKey: "errorDescriptionDefault",
  },
};
