"use client";

import { useEffect } from "react";
import { ErrorFallbackPresenter } from "@/components/ErrorBoundary/ErrorFallback.presenter";
import { reportError } from "@/lib/error/reportError";

export default function AppErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error, {
      boundaryName: "AppErrorPage",
      digest: error.digest,
    });
  }, [error]);

  return (
    <ErrorFallbackPresenter
      error={error}
      resetErrorBoundary={reset}
      variant="fullscreen"
    />
  );
}
