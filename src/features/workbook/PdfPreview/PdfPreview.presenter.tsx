import { ArrowLeftIcon, DownloadIcon } from "@radix-ui/react-icons";
import { Button } from "@radix-ui/themes";
import type { FC } from "react";
import { useI18n } from "@/i18n/useI18n";
import { localMessages } from "./i18n";
import styles from "./PdfPreview.module.css";

export type PdfPreviewPresenterProps = {
  pdfUrl: string | null;
  sheetName?: string;
  onBack: () => void;
  onDownload: () => void;
};

export const PdfPreviewPresenter: FC<PdfPreviewPresenterProps> = ({
  pdfUrl,
  sheetName,
  onBack,
  onDownload,
}) => {
  const { t } = useI18n(localMessages);

  if (!pdfUrl) {
    return null;
  }

  return (
    <div className={styles.pdfPreview}>
      <div className={styles.pdfPreview__header}>
        <div className={styles.pdfPreview__headerLeft}>
          <Button type="button" onClick={onBack} variant="soft" color="gray">
            <ArrowLeftIcon />
            {t("backToEditor")}
          </Button>
          <div className={styles.pdfPreview__title}>
            {t("printPreview")}
            {sheetName ? ` - ${sheetName}` : ""}
          </div>
        </div>

        <div className={styles.pdfPreview__headerRight}>
          <Button
            type="button"
            onClick={onDownload}
            color="red"
            variant="solid"
          >
            <DownloadIcon />
            {t("downloadPdf")}
          </Button>
        </div>
      </div>

      <div className={styles.pdfPreview__content}>
        <iframe
          src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=1`}
          title={t("pdfPreviewIframeTitle")}
          className={styles.pdfPreview__iframe}
        />
      </div>
    </div>
  );
};
