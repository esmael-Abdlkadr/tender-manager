import type { FileReading, Upload } from '@tender/contract';
import { formatCount, formatDate, formatFileSize } from '@tender/text';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Button } from '../ui/button';
import { FoundRules } from './found-rules';
import styles from './upload-list.module.css';
import { useReadFile } from './use-uploads';

const failureMessages: Record<NonNullable<FileReading['failure']>, string> = {
  busy: 'Gemini is busy, or its free calls for today are used up. Try again later, or read the file yourself.',
  cannotOpen: 'The agent cannot open this PDF. It may be broken or need a password.',
  limitReached: 'The agent reached its limit for today. Please read the file yourself.',
  noAnswer: 'The agent did not finish. Try again, or read the file yourself.',
  noText: 'This PDF has no text. It is probably a scan, so please read it yourself.',
  notConnected: 'The agent is not connected here. Please read the file yourself.',
};

type UploadItemProps = {
  isNew: boolean;
  isRemoving: boolean;
  noticeId: string;
  onRemove: () => void;
  upload: Upload;
};

export function UploadItem({ isNew, isRemoving, noticeId, onRemove, upload }: UploadItemProps) {
  const item = useRef<HTMLLIElement>(null);
  const readFile = useReadFile();
  const { byteSize, expiresAt, fileName, id } = upload;
  const reading = upload.reading?.noticeId === noticeId ? upload.reading : null;
  const isReading = readFile.isPending || reading?.state === 'reading';

  useEffect(() => {
    if (isNew) {
      item.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isNew, reading?.state]);

  return (
    <li className={styles.item} ref={item}>
      <div>
        <strong className={styles.name}>{fileName}</strong>
        <p className={styles.details}>
          {formatFileSize(byteSize)}, deleted on {formatDate(expiresAt)}
        </p>
      </div>
      <div className={styles.actions}>
        {reading?.state !== 'done' && (
          <Button
            disabled={isReading}
            kind="main"
            onClick={() => {
              readFile.mutate(id);
            }}
          >
            {readButtonLabel(isReading, reading)}
          </Button>
        )}
        <Button aria-label={`Remove ${fileName}`} disabled={isRemoving} onClick={onRemove}>
          Remove
        </Button>
      </div>

      {readFile.isError && (
        <p className={styles.error} role="alert">
          {readFile.error.message}
        </p>
      )}
      {reading?.failure && !isReading && (
        <p className={styles.problem} role="status">
          {failureMessages[reading.failure]}
        </p>
      )}
      {reading?.state === 'done' && <Findings reading={reading} uploadId={id} />}
    </li>
  );
}

function readButtonLabel(isReading: boolean, reading: FileReading | null): string {
  if (isReading) {
    return 'Reading';
  }
  return reading ? 'Try again' : 'Let the agent read it';
}

function Findings({ reading, uploadId }: { reading: FileReading; uploadId: string }) {
  const { isUsed, pageCount, readPages, rules } = reading;

  return (
    <div className={styles.findings}>
      <p>
        {readPages < pageCount
          ? `The agent read the first ${readPages} of ${pageCount} pages. Please read the others yourself.`
          : `The agent read ${formatCount(pageCount, 'page')}.`}{' '}
        {rules.length === 0 && 'It found nothing that changes the rules we know.'}
        {isUsed && (
          <>
            You used its rules in this bid. <Link to="/bid">See what they hit</Link>
          </>
        )}
      </p>
      {rules.length > 0 && !isUsed && <FoundRules rules={rules} uploadId={uploadId} />}
    </div>
  );
}
