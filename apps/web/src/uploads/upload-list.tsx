import type { Upload } from '@tender/contract';
import { UploadItem } from './upload-item';
import styles from './upload-list.module.css';
import { useRemoveUpload } from './use-uploads';

type UploadListProps = { newId: string | undefined; noticeId: string; uploads: Upload[] };

export function UploadList({ newId, noticeId, uploads }: UploadListProps) {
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
          <UploadItem
            isNew={upload.id === newId}
            isRemoving={removeUpload.isPending}
            key={upload.id}
            noticeId={noticeId}
            onRemove={() => {
              removeUpload.mutate(upload.id);
            }}
            upload={upload}
          />
        ))}
      </ul>
    </>
  );
}
