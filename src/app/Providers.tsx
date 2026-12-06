"use client";

import { Theme } from "@radix-ui/themes";
import { ThemeProvider as NextThemeProvider } from "next-themes";
import type { FC, ReactNode } from "react";
import { AccessLogProvider } from "@/lib/analytics/AccessLogProvider";
import styles from "./Providers.module.css";

type Props = {
  children: ReactNode;
};

export const Providers: FC<Props> = ({ children }) => {
  return (
    <NextThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <Theme
        accentColor="blue"
        grayColor="gray"
        radius="large"
        className={styles.theme}
      >
        <AccessLogProvider>{children}</AccessLogProvider>
      </Theme>
    </NextThemeProvider>
  );
};
