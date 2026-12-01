import { DotsVerticalIcon } from "@radix-ui/react-icons";
import { Box, DropdownMenu, Flex, IconButton } from "@radix-ui/themes";
import clsx from "clsx";
import type { FC, MouseEvent as ReactMouseEvent } from "react";
import { useI18n } from "@/i18n/useI18n";
import type {
  InsertPosition,
  RowStatus as RowStatusType,
} from "../stores/types";
import { localMessages } from "./i18n";
import styles from "./RowStatus.module.css";

const RowStatusMarker: FC<{ status?: RowStatusType }> = ({
  status = "none",
}) => {
  const { t } = useI18n(localMessages);

  const statusLabel: Record<RowStatusType, string> = {
    added: t("statusAdded"),
    edited: t("statusEdited"),
    deleted: t("statusDeleted"),
    none: t("statusNone"),
  };

  return (
    <Box
      title={statusLabel[status]}
      className={clsx(styles.marker, status !== "none" && styles[status])}
    />
  );
};

const RowActionMenu: FC<{
  selectedCount: number;
  canRevert: boolean;
  canDelete: boolean;
  onMenuOpenChange?: (open: boolean) => void;
  onInsertRow: (position: InsertPosition) => void;
  onDuplicateRow: (position: InsertPosition) => void;
  onDeleteRow: () => void;
  onRevertRow: () => void;
}> = ({
  selectedCount,
  canRevert,
  canDelete,
  onMenuOpenChange,
  onInsertRow,
  onDuplicateRow,
  onDeleteRow,
  onRevertRow,
}) => {
  const { t } = useI18n(localMessages);
  const isMulti = selectedCount > 1;

  return (
    <DropdownMenu.Root onOpenChange={onMenuOpenChange}>
      <DropdownMenu.Trigger>
        <IconButton
          variant="ghost"
          size="1"
          color="gray"
          aria-label={t("menuAriaLabel")}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <DotsVerticalIcon />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content onMouseDown={(event) => event.stopPropagation()}>
        <DropdownMenu.Item onSelect={() => onInsertRow("above")}>
          {isMulti
            ? t("insertMultipleAbove", { count: selectedCount })
            : t("insertAbove")}
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => onInsertRow("below")}>
          {isMulti
            ? t("insertMultipleBelow", { count: selectedCount })
            : t("insertBelow")}
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item onSelect={() => onDuplicateRow("above")}>
          {isMulti
            ? t("duplicateMultipleAbove", { count: selectedCount })
            : t("duplicateAbove")}
        </DropdownMenu.Item>
        <DropdownMenu.Item onSelect={() => onDuplicateRow("below")}>
          {isMulti
            ? t("duplicateMultipleBelow", { count: selectedCount })
            : t("duplicateBelow")}
        </DropdownMenu.Item>
        {(canRevert || canDelete) && <DropdownMenu.Separator />}
        {canRevert && (
          <DropdownMenu.Item onSelect={onRevertRow}>
            {isMulti
              ? t("revertMultipleRows", { count: selectedCount })
              : t("revertRow")}
          </DropdownMenu.Item>
        )}
        {canDelete && (
          <DropdownMenu.Item color="red" onSelect={onDeleteRow}>
            {isMulti
              ? t("deleteMultipleRows", { count: selectedCount })
              : t("deleteRow")}
          </DropdownMenu.Item>
        )}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
};

export type RowStatusPresenterProps = {
  status: RowStatusType;
  popoverId?: string;
  isSubtotal?: boolean;
  isReadOnly?: boolean;
  isSelected?: boolean;
  selectedCount?: number;
  canRevert?: boolean;
  canDelete?: boolean;
  onMouseDown?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onMouseEnter?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onMenuOpenChange?: (open: boolean) => void;
  onInsertRow: (position: InsertPosition) => void;
  onDuplicateRow: (position: InsertPosition) => void;
  onDeleteRow: () => void;
  onRevertRow: () => void;
};

export const RowStatusPresenter: FC<RowStatusPresenterProps> = ({
  status,
  isSubtotal,
  isReadOnly,
  isSelected = false,
  selectedCount = 1,
  canRevert = status !== "none",
  canDelete = status !== "deleted",
  onMouseDown,
  onMouseEnter,
  onMenuOpenChange,
  onInsertRow,
  onDuplicateRow,
  onDeleteRow,
  onRevertRow,
}) => {
  if (isSubtotal) {
    return (
      <Flex
        align="center"
        justify="center"
        width="100%"
        height="100%"
        style={{ backgroundColor: "var(--gray-3)" }}
      />
    );
  }

  return (
    <Flex
      align="center"
      justify="between"
      className={clsx(styles.rowStatus, isSelected && styles.selected)}
      onMouseDown={onMouseDown}
      onMouseEnter={onMouseEnter}
    >
      <RowStatusMarker status={status} />
      {!isReadOnly && (
        <RowActionMenu
          selectedCount={selectedCount}
          canRevert={canRevert}
          canDelete={canDelete}
          onMenuOpenChange={onMenuOpenChange}
          onInsertRow={onInsertRow}
          onDuplicateRow={onDuplicateRow}
          onDeleteRow={onDeleteRow}
          onRevertRow={onRevertRow}
        />
      )}
    </Flex>
  );
};
