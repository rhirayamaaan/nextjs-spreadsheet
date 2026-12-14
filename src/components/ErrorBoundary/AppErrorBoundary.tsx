"use client";

import type { ErrorInfo, FC, ReactNode } from "react";
import {
  ErrorBoundary,
  type ErrorBoundaryPropsWithRender,
} from "react-error-boundary";
import { reportError } from "@/lib/error/reportError";
import {
  ErrorFallbackPresenter,
  type ErrorFallbackVariant,
} from "./ErrorFallback.presenter";

export type AppErrorBoundaryProps = {
  children: ReactNode;
  boundaryName?: string;
  variant?: ErrorFallbackVariant;
  title?: string;
  description?: string;
  resetKeys?: unknown[];
  onReset?: () => void;
  onError?: (error: unknown, info: ErrorInfo) => void;
  fallbackRender?: ErrorBoundaryPropsWithRender["fallbackRender"];
};

/**
 * アプリケーション共通の ErrorBoundary ラッパー。
 * - react-error-boundary をベースに、reportError による自動エラー分類・ログ出力を統合
 * - デフォルトで Radix UI Themes + i18n 対応の ErrorFallbackPresenter を描画
 */
export const AppErrorBoundary: FC<AppErrorBoundaryProps> = ({
  children,
  boundaryName,
  variant = "fullscreen",
  title,
  description,
  resetKeys,
  onReset,
  onError,
  fallbackRender,
}) => {
  const handleError = (error: unknown, info: ErrorInfo) => {
    reportError(error, {
      boundaryName: boundaryName ?? "AppErrorBoundary",
      componentStack: info.componentStack,
    });
    onError?.(error, info);
  };

  return (
    <ErrorBoundary
      onError={handleError}
      onReset={onReset}
      resetKeys={resetKeys}
      fallbackRender={
        fallbackRender ??
        ((props) => (
          <ErrorFallbackPresenter
            error={props.error}
            resetErrorBoundary={props.resetErrorBoundary}
            variant={variant}
            title={title}
            description={description}
          />
        ))
      }
    >
      {children}
    </ErrorBoundary>
  );
};
