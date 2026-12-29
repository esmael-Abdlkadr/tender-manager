import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import styles from './copy-button.module.css';

type CopyButtonProps = { label: string; text: string };

export function CopyButton({ label, text }: CopyButtonProps) {
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const isCopied = copiedText === text;
  const Icon = isCopied ? Check : Copy;

  async function handleClick() {
    await navigator.clipboard.writeText(text);
    setCopiedText(text);
  }

  return (
    <button
      aria-label={isCopied ? 'Copied' : label}
      className={styles.button}
      onClick={() => void handleClick()}
      type="button"
    >
      <Icon aria-hidden size={16} />
    </button>
  );
}
