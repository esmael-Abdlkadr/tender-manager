import { maxUploadBytes, maxUploadsPerVisitor } from '@tender/contract';
import { UploadForm } from './upload-form';
import { UploadList } from './upload-list';
import { formatFileSize } from './format';
import { useUploads } from './use-uploads';

export function UploadsPage() {
  const { data: uploads } = useUploads();
  const isFull = uploads !== undefined && uploads.length >= maxUploadsPerVisitor;

  return (
    <>
      <h1>Files from the buyer</h1>
      <p>
        Add a PDF that the buyer published. You can keep {maxUploadsPerVisitor} files of up to{' '}
        {formatFileSize(maxUploadBytes)} each. We delete them after 7 days. Please add public files
        only.
      </p>
      <UploadForm isDisabled={!uploads || isFull} />
      {uploads && <UploadList uploads={uploads} />}
    </>
  );
}
