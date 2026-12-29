import type { Upload } from '@tender/contract';
import { formatDate, formatFileSize } from './format';
import styles from './upload-list.module.css';
import { useRemoveUpload } from './use-uploads';

type UploadListProps = { uploads: Upload[] };

export function UploadList({ uploads }: UploadListProps) {
  const removeUpload = useRemoveUpload();

  if (uploads.length === 0) {
    return <p>No files yet.</p>;
  }

  return (
    <ul className={styles.list}>
      {uploads.map((upload) => (
        <li className={styles.item} key={upload.id}>
          <div>
            <strong className={styles.name}>{upload.fileName}</strong>
            <p className={styles.details}>
              {formatFileSize(upload.byteSize)}, deleted on {formatDate(upload.expiresAt)}
            </p>
          </div>
          <button
            aria-label={`Remove ${upload.fileName}`}
            className={styles.remove}
            disabled={removeUpload.isPending}
            onClick={() => {
              removeUpload.mutate(upload.id);
            }}
            type="button"
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}
