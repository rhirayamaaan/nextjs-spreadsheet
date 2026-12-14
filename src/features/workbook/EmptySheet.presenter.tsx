import { MagnifyingGlassIcon, TableIcon } from "@radix-ui/react-icons";
import { Button, Flex, Text } from "@radix-ui/themes";
import type { FC } from "react";
import { useI18n } from "@/i18n/useI18n";
import styles from "./EmptySheet.module.css";
import { localMessages } from "./i18n";

export type EmptySheetPresenterProps = {
  variant?: "no-sheets" | "search-required";
  message?: string;
  onOpenMenu?: () => void;
};

export const EmptySheetPresenter: FC<EmptySheetPresenterProps> = ({
  variant = "no-sheets",
  message,
  onOpenMenu,
}) => {
  const { t } = useI18n(localMessages);

  const displayMessage =
    message ??
    (variant === "search-required"
      ? t("requiredFiltersNotApplied")
      : t("noOpenSheets"));

  return (
    <Flex
      direction="column"
      align="center"
      justify="center"
      className={styles.container}
    >
      <div className={styles.iconWrapper}>
        {variant === "search-required" ? (
          <MagnifyingGlassIcon width="36" height="36" />
        ) : (
          <TableIcon width="36" height="36" />
        )}
      </div>
      <Text size="3" className={styles.message}>
        {displayMessage}
      </Text>
      {onOpenMenu && (
        <Button
          variant="soft"
          size="2"
          onClick={onOpenMenu}
          className={styles.openMenuButton}
        >
          {t("openSheetMenu")}
        </Button>
      )}
    </Flex>
  );
};
