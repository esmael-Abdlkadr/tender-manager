import type { ComponentProps } from 'react';
import styles from './button.module.css';

type ButtonLinkProps = Omit<ComponentProps<'a'>, 'className'>;

export function ButtonLink(props: ButtonLinkProps) {
  return <a {...props} className={styles.button} data-kind="quiet" />;
}
