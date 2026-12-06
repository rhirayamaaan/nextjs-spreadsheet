"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  type FC,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { createDefaultTransport } from "./transports";
import type {
  AccessLogContext,
  AccessLogEntry,
  AccessLogEventId,
  LogTransport,
  TrackArgs,
} from "./types";

export type AccessLogContextValue = {
  track: <T extends AccessLogEventId>(id: T, ...args: TrackArgs<T>) => void;
  updateContext: (partial: Partial<AccessLogContext>) => void;
};

export const AccessLogReactContext =
  createContext<AccessLogContextValue | null>(null);

const RouteViewTracker: FC<{
  onTrackPageView: (path: string, search?: string) => void;
}> = ({ onTrackPageView }) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // 開発時の React StrictMode による二重送信を抑止するため、直前に送信したパスキーを保持
  const lastTrackedKeyRef = useRef<string | null>(null);

  const search = searchParams.toString();

  useEffect(() => {
    const key = search ? `${pathname}?${search}` : pathname;
    // 開発時の React StrictMode（マウント→アンマウント→再マウント）による二重送信を抑止
    if (
      process.env.NODE_ENV === "development" &&
      lastTrackedKeyRef.current === key
    ) {
      return;
    }
    lastTrackedKeyRef.current = key;
    onTrackPageView(pathname, search || undefined);
  }, [pathname, search, onTrackPageView]);

  return null;
};

export type AccessLogProviderProps = {
  children: ReactNode;
  transport?: LogTransport;
  initialContext?: AccessLogContext;
};

export const AccessLogProvider: FC<AccessLogProviderProps> = ({
  children,
  transport,
  initialContext,
}) => {
  const resolvedTransport = useMemo(
    () => transport ?? createDefaultTransport(),
    [transport],
  );

  const pathname = usePathname();
  const sharedContextRef = useRef<AccessLogContext>({
    ...initialContext,
  });

  const updateContext = useCallback((partial: Partial<AccessLogContext>) => {
    sharedContextRef.current = {
      ...sharedContextRef.current,
      ...partial,
    };
  }, []);

  const track = useCallback(
    <T extends AccessLogEventId>(id: T, ...args: TrackArgs<T>) => {
      const payload = (args[0] ?? undefined) as AccessLogEntry<T>["payload"];
      const entry: AccessLogEntry<T> = {
        id,
        payload,
        context: {
          ...sharedContextRef.current,
          path: pathname,
        },
        timestamp: new Date().toISOString(),
      };
      void resolvedTransport.send(entry);
    },
    [pathname, resolvedTransport],
  );

  const handleTrackPageView = useCallback(
    (path: string, search?: string) => {
      track("common/page/view", { path, search });
    },
    [track],
  );

  const value = useMemo<AccessLogContextValue>(
    () => ({ track, updateContext }),
    [track, updateContext],
  );

  return (
    <AccessLogReactContext.Provider value={value}>
      <Suspense fallback={null}>
        <RouteViewTracker onTrackPageView={handleTrackPageView} />
      </Suspense>
      {children}
    </AccessLogReactContext.Provider>
  );
};
