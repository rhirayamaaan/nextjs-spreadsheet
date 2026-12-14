import { Suspense } from "react";
import { AppErrorBoundary } from "@/components/ErrorBoundary/AppErrorBoundary";
import { PreviewContainerDynamic } from "@/features/preview/containers/dynamic";

export default function PreviewPage() {
  return (
    <AppErrorBoundary boundaryName="PreviewPage" variant="fullscreen">
      <Suspense fallback={<div>プレビュー画面を読み込んでいます...</div>}>
        <PreviewContainerDynamic />
      </Suspense>
    </AppErrorBoundary>
  );
}
