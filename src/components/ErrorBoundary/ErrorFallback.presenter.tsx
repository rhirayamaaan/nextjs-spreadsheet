"use client";

import { ExclamationTriangleIcon, ReloadIcon } from "@radix-ui/react-icons";
import { Button, Callout, Card, Flex, Heading, Text } from "@radix-ui/themes";
import type { FC } from "react";
import { commonMessages } from "@/i18n/common";
import { useI18n } from "@/i18n/useI18n";
import { AUTH_ROUTES } from "@/lib/api/auth0/routes";
import { ERROR_CATEGORY } from "@/lib/error/codes";
import { classifyError } from "@/lib/error/errors";
import { ERROR_MESSAGE_KEYS_BY_CATEGORY } from "@/lib/error/messages";

export type ErrorFallbackVariant = "fullscreen" | "inline";

export type ErrorFallbackPresenterProps = {
  error: unknown;
  resetErrorBoundary?: () => void;
  variant?: ErrorFallbackVariant;
  title?: string;
  description?: string;
};

export const ErrorFallbackPresenter: FC<ErrorFallbackPresenterProps> = ({
  error,
  resetErrorBoundary,
  variant = "fullscreen",
  title,
  description,
}) => {
  const { t } = useI18n(commonMessages);
  const classified = classifyError(error);
  const messageKeys = ERROR_MESSAGE_KEYS_BY_CATEGORY[classified.category];

  const resolvedTitle = title ?? t(messageKeys.titleKey);
  const resolvedDescription = description ?? t(messageKeys.descriptionKey);

  const isAuthError = classified.category === ERROR_CATEGORY.AUTH;
  const showDevDetail =
    process.env.NODE_ENV !== "production" && Boolean(classified.message);

  return (
    <Flex
      align="center"
      justify="center"
      width="100%"
      height={variant === "fullscreen" ? "100vh" : "100%"}
      p="4"
    >
      <Card size="3" style={{ maxWidth: 480, width: "100%" }}>
        <Flex direction="column" gap="3">
          <Flex align="center" gap="2">
            <ExclamationTriangleIcon
              width={20}
              height={20}
              color="var(--red-9)"
            />
            <Heading size="4">{resolvedTitle}</Heading>
          </Flex>

          <Text size="2" color="gray">
            {resolvedDescription}
          </Text>

          {showDevDetail && (
            <Callout.Root color="red" variant="surface" size="1">
              <Callout.Text>
                {classified.code ? `[${classified.code}] ` : ""}
                {classified.message}
              </Callout.Text>
            </Callout.Root>
          )}

          <Flex gap="2" justify="end" mt="1">
            {isAuthError && (
              <Button variant="solid" asChild>
                <a href={AUTH_ROUTES.LOGIN}>{t("errorLogin")}</a>
              </Button>
            )}
            {resetErrorBoundary && (
              <Button
                variant={isAuthError ? "soft" : "solid"}
                onClick={resetErrorBoundary}
              >
                <ReloadIcon />
                {t("errorRetry")}
              </Button>
            )}
          </Flex>
        </Flex>
      </Card>
    </Flex>
  );
};
