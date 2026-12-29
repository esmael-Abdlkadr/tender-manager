import { maxUploadBytes, maxUploadsPerVisitor } from '@tender/contract';
import { formatFileSize } from '../text/format';
import { Page } from '../ui/page';
import { UploadForm } from './upload-form';
import { UploadList } from './upload-list';
import { useUploads } from './use-uploads';

export function UploadsPage() {
  const { data: uploads } = useUploads();
  const isFull = uploads !== undefined && uploads.length >= maxUploadsPerVisitor;

  return (
    <Page
      intro={`Add a PDF that the buyer published. You can keep ${maxUploadsPerVisitor} files of up to ${formatFileSize(maxUploadBytes)} each. We delete them after 7 days. Please add public files only.`}
      title="Buyer documents"
    >
      <UploadForm isDisabled={!uploads || isFull} />
      {uploads && <UploadList uploads={uploads} />}
    </Page>
  );
}
