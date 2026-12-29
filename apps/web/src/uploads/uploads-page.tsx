import { maxUploadBytes, maxUploadsPerVisitor } from '@tender/contract';
import { formatFileSize } from '@tender/text';
import { useBid } from '../bid/use-bid';
import { Page } from '../ui/page';
import { BuyerQuestion } from './buyer-question';
import { FileNews } from './file-news';
import { UploadForm } from './upload-form';
import { UploadList } from './upload-list';
import styles from './upload-list.module.css';
import { useAddUpload, useUploads } from './use-uploads';

export function UploadsPage() {
  const { buyerQuestion, fileNews, notice } = useBid();
  const { data: uploads, error, isError } = useUploads();
  const addUpload = useAddUpload();
  const isFull = uploads !== undefined && uploads.length >= maxUploadsPerVisitor;

  return (
    <Page
      intro={`Add a PDF that the buyer published, and the agent finds the rules that are different. You can keep ${maxUploadsPerVisitor} files of up to ${formatFileSize(maxUploadBytes)} each. We delete them after 7 days. Please add public files only, because the text goes to Gemini.`}
      title="Buyer documents"
    >
      {fileNews && <FileNews key={notice.id} news={fileNews} notice={notice} />}
      <UploadForm addUpload={addUpload} isDisabled={!uploads || isFull} />
      {isError && (
        <p className={styles.error} role="alert">
          Your files cannot be shown. {error.message}
        </p>
      )}
      {uploads && <UploadList newId={addUpload.data?.id} noticeId={notice.id} uploads={uploads} />}
      {buyerQuestion && (
        <BuyerQuestion
          key={`${notice.id}-${buyerQuestion.askedAt ?? ''}`}
          noticeId={notice.id}
          question={buyerQuestion}
        />
      )}
    </Page>
  );
}
