import { maxUploadBytes, maxUploadsPerVisitor } from '@tender/contract';
import { formatFileSize } from '@tender/text';
import { useBid } from '../bid/use-bid';
import { Page } from '../ui/page';
import { BuyerQuestion } from './buyer-question';
import { FileNews } from './file-news';
import { UploadForm } from './upload-form';
import { UploadList } from './upload-list';
import styles from './upload-list.module.css';
import { useUploads } from './use-uploads';

export function UploadsPage() {
  const { buyerQuestion, fileNews, notice } = useBid();
  const { data: uploads, error, isError } = useUploads();
  const isFull = uploads !== undefined && uploads.length >= maxUploadsPerVisitor;

  return (
    <Page
      intro={`Add a PDF that the buyer published. You can keep ${maxUploadsPerVisitor} files of up to ${formatFileSize(maxUploadBytes)} each. We delete them after 7 days. Please add public files only.`}
      title="Buyer documents"
    >
      {fileNews && <FileNews key={notice.id} news={fileNews} notice={notice} />}
      {buyerQuestion && (
        <BuyerQuestion
          key={`${notice.id}-${buyerQuestion.askedAt ?? ''}`}
          noticeId={notice.id}
          question={buyerQuestion}
        />
      )}
      <UploadForm isDisabled={!uploads || isFull} />
      {isError && (
        <p className={styles.error} role="alert">
          Your files cannot be shown. {error.message}
        </p>
      )}
      {uploads && <UploadList uploads={uploads} />}
    </Page>
  );
}
