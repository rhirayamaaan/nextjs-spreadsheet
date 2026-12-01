import {
  ChevronDownIcon,
  CopyIcon,
  Cross2Icon,
  PlusIcon,
  ResetIcon,
  TrashIcon,
} from "@radix-ui/react-icons";
import {
  Badge,
  Button,
  DropdownMenu,
  IconButton,
  Separator,
  Tooltip,
} from "@radix-ui/themes";
import type { FC } from "react";
import { useI18n } from "@/i18n/useI18n";
import type { InsertPosition } from "../stores/types";
import { rowSelectionActionBarMessages } from "./i18n";
import styles from "./RowSelectionActionBar.module.css";

export type RowSelectionActionBarPresenterProps = {
  selectedCount: number;
  canRevert: boolean;
  canDelete: boolean;
  onInsert: (position: InsertPosition) => void;
  onDuplicate: (position: InsertPosition) => void;
  onDelete: () => void;
  onRevert: () => void;
  onClearSelection: () => void;
};

export const RowSelectionActionBarPresenter: FC<
  RowSelectionActionBarPresenterProps
> = ({
  selectedCount,
  canRevert,
  canDelete,
  onInsert,
  onDuplicate,
  onDelete,
  onRevert,
  onClearSelection,
}) => {
  const { t } = useI18n(rowSelectionActionBarMessages);

  return (
    <div
      className={styles.actionBar}
      role="toolbar"
      aria-label={t("selectedCount", { count: selectedCount })}
    >
      <Badge variant="soft" size="2">
        {t("selectedCount", { count: selectedCount })}
      </Badge>

      <Separator orientation="vertical" size="1" />

      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          <Button type="button" variant="soft" size="1">
            <PlusIcon />
            {t("insert")}
            <ChevronDownIcon />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content size="2">
          <DropdownMenu.Item onClick={() => onInsert("above")}>
            {t("insertAbove", { count: selectedCount })}
          </DropdownMenu.Item>
          <DropdownMenu.Item onClick={() => onInsert("below")}>
            {t("insertBelow", { count: selectedCount })}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          <Button type="button" variant="soft" size="1">
            <CopyIcon />
            {t("duplicate")}
            <ChevronDownIcon />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content size="2">
          <DropdownMenu.Item onClick={() => onDuplicate("above")}>
            {t("duplicateAbove", { count: selectedCount })}
          </DropdownMenu.Item>
          <DropdownMenu.Item onClick={() => onDuplicate("below")}>
            {t("duplicateBelow", { count: selectedCount })}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>

      <Button
        type="button"
        variant="soft"
        size="1"
        color="gray"
        disabled={!canRevert}
        onClick={onRevert}
      >
        <ResetIcon />
        {t("revert")}
      </Button>

      <Button
        type="button"
        variant="soft"
        size="1"
        color="red"
        disabled={!canDelete}
        onClick={onDelete}
      >
        <TrashIcon />
        {t("delete")}
      </Button>

      <Separator orientation="vertical" size="1" />

      <Tooltip content={t("clearSelection")}>
        <IconButton
          type="button"
          variant="ghost"
          size="1"
          color="gray"
          aria-label={t("clearSelection")}
          onClick={onClearSelection}
        >
          <Cross2Icon />
        </IconButton>
      </Tooltip>
    </div>
  );
};
