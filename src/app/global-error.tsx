"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/error/reportError";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportError(error, {
      boundaryName: "GlobalErrorPage",
      digest: error.digest,
    });
  }, [error]);

  return (
    <html lang="ja">
      <body
        style={{
          margin: 0,
          fontFamily: "system-ui, -apple-system, sans-serif",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "16px",
          backgroundColor: "#f8f9fa",
          color: "#1c2024",
        }}
      >
        <div
          style={{
            maxWidth: 440,
            width: "100%",
            padding: "24px",
            borderRadius: "12px",
            backgroundColor: "#ffffff",
            border: "1px solid #e0e0e0",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)",
          }}
        >
          <h2 style={{ margin: "0 0 8px", fontSize: "18px" }}>
            予期せぬエラーが発生しました
          </h2>
          <p style={{ margin: "0 0 16px", fontSize: "14px", color: "#60646c" }}>
            アプリケーションの読み込み中に問題が発生しました。再試行するか、ページを再読み込みしてください。
          </p>
          <div
            style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}
          >
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "8px 14px",
                borderRadius: "6px",
                border: "1px solid #d0d0d0",
                backgroundColor: "#ffffff",
                cursor: "pointer",
              }}
            >
              ページを再読み込み
            </button>
            <button
              type="button"
              onClick={reset}
              style={{
                padding: "8px 14px",
                borderRadius: "6px",
                border: "none",
                backgroundColor: "#0090ff",
                color: "#ffffff",
                cursor: "pointer",
              }}
            >
              再試行
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
