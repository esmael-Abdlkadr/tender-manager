import { FileUp } from 'lucide-react';
import type { ChangeEvent } from 'react';
import styles from './upload-form.module.css';
import { useAddUpload } from './use-uploads';

type UploadFormProps = { isDisabled: boolean };

export function UploadForm({ isDisabled }: UploadFormProps) {
  const addUpload = useAddUpload();

  function handleChange({ currentTarget }: ChangeEvent<HTMLInputElement>) {
    const file = currentTarget.files?.item(0);
    if (file) {
      addUpload.mutate(file);
    }
    currentTarget.value = '';
  }

  return (
    <div>
      <label className={styles.zone}>
        <FileUp aria-hidden size={24} />
        <strong>{addUpload.isPending ? 'Adding the file' : 'Add a PDF'}</strong>
        <small>Drop it here or click to choose</small>
        <input
          accept="application/pdf"
          className={styles.input}
          disabled={isDisabled || addUpload.isPending}
          onChange={handleChange}
          type="file"
        />
      </label>
      {addUpload.isError && (
        <p className={styles.error} role="alert">
          {addUpload.error.message}
        </p>
      )}
    </div>
  );
}
