import { maxUploadBytes, maxUploadsPerVisitor } from '@tender/contract';
import { useBid } from '../bid/use-bid';
import { formatFileSize } from '../text/format';
import { Page } from '../ui/page';
import { FileNews } from './file-news';
import { UploadForm } from './upload-form';
import { UploadList } from './upload-list';
import { useUploads } from './use-uploads';

export function UploadsPage() {
  const { fileNews, notice } = useBid();
  const { data: uploads } = useUploads();
  const isFull = uploads !== undefined && uploads.length >= maxUploadsPerVisitor;

  return (
    <Page
      intro={`Add a PDF that the buyer published. You can keep ${maxUploadsPerVisitor} files of up to ${formatFileSize(maxUploadBytes)} each. We delete them after 7 days. Please add public files only.`}
      title="Buyer documents"
    >
      {fileNews && <FileNews key={notice.id} news={fileNews} notice={notice} />}
      <UploadForm isDisabled={!uploads || isFull} />
      {uploads && <UploadList uploads={uploads} />}
    </Page>
  );
}
