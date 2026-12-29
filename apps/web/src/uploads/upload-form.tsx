import { FileUp } from 'lucide-react';
import type { ChangeEvent } from 'react';
import styles from './upload-form.module.css';
import type { useAddUpload } from './use-uploads';

const exampleUrl = '/example-buyer-file.pdf';
const exampleName = 'Example, not from the buyer.pdf';

type UploadFormProps = { addUpload: ReturnType<typeof useAddUpload>; isDisabled: boolean };

export function UploadForm({ addUpload, isDisabled }: UploadFormProps) {
  function handleChange({ currentTarget }: ChangeEvent<HTMLInputElement>) {
    const file = currentTarget.files?.item(0);
    if (file) {
      addUpload.mutate(() => file);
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
      <p className={styles.example}>
        No file here?{' '}
        <button
          disabled={isDisabled || addUpload.isPending}
          onClick={() => {
            addUpload.mutate(readExample);
          }}
          type="button"
        >
          Add our example file
        </button>
        . It is written for this demo and does not come from the buyer.
      </p>
      {addUpload.isError && (
        <p className={styles.error} role="alert">
          {addUpload.error.message}
        </p>
      )}
    </div>
  );
}

async function readExample(): Promise<File> {
  const response = await fetch(exampleUrl).catch(() => null);
  if (!response?.ok) {
    throw new Error('The example file did not load. Please try again.');
  }
  return new File([await response.blob()], exampleName, { type: 'application/pdf' });
}
