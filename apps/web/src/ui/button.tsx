import type { ComponentProps } from 'react';
import styles from './button.module.css';

type ButtonProps = Omit<ComponentProps<'button'>, 'className'> & {
  kind?: 'main' | 'quiet';
};

export function Button({ kind = 'quiet', type = 'button', ...props }: ButtonProps) {
  return <button {...props} className={styles.button} data-kind={kind} type={type} />;
}
