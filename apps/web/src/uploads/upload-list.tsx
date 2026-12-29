import type { Upload } from '@tender/contract';
import { formatDate, formatFileSize } from '@tender/text';
import { Button } from '../ui/button';
import styles from './upload-list.module.css';
import { useRemoveUpload } from './use-uploads';

type UploadListProps = { uploads: Upload[] };

export function UploadList({ uploads }: UploadListProps) {
  const removeUpload = useRemoveUpload();

  if (uploads.length === 0) {
    return <p className={styles.empty}>No files yet.</p>;
  }

  return (
    <>
      {removeUpload.isError && (
        <p className={styles.error} role="alert">
          {removeUpload.error.message}
        </p>
      )}
      <ul>
        {uploads.map((upload) => (
          <li className={styles.item} key={upload.id}>
            <div>
              <strong className={styles.name}>{upload.fileName}</strong>
              <p className={styles.details}>
                {formatFileSize(upload.byteSize)}, deleted on {formatDate(upload.expiresAt)}
              </p>
            </div>
            <Button
              aria-label={`Remove ${upload.fileName}`}
              disabled={removeUpload.isPending}
              onClick={() => {
                removeUpload.mutate(upload.id);
              }}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
