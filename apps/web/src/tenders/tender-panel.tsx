import type { JudgedTender } from '@tender/contract';
import type { Decision } from '@tender/engine';
import { formatDateTime, formatValue } from '@tender/text';
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Button } from '../ui/button';
import { Verdict } from '../ui/verdict';
import { useVisit } from '../visitor/use-visit';
import { decisionTones } from './decision-tones';
import styles from './tender-panel.module.css';
import { TenderRules } from './tender-rules';
import { useStartBid } from './use-scout';

const titles: Record<Decision, string> = {
  bid: 'Bid',
  bidIf: 'Bid if this works',
  readFile: 'Read the file first',
  notRead: 'Not read yet',
  doNotBid: 'Do not bid',
};

const explanations: Record<Decision, string> = {
  bid: 'We meet every strict rule in the notice.',
  bidIf: 'No strict rule stops us, but these need work.',
  readFile: 'The notice gives no strict rules. They may be in the buyer’s files.',
  notRead: 'The agent has not read the rules of this tender yet. It tries again every 30 minutes.',
  doNotBid: 'A strict rule stops us, and the buyer gives no other way.',
};

type TenderPanelProps = { isChosen: boolean; tender: JudgedTender | undefined };

export function TenderPanel({ isChosen, tender }: TenderPanelProps) {
  const panel = useRef<HTMLElement>(null);
  const tenderId = tender?.id;
  const { data: visit } = useVisit();
  const startBid = useStartBid();

  useEffect(() => {
    panel.current?.scrollTo(0, 0);
    if (isChosen) {
      panel.current?.scrollIntoView({ block: 'start' });
    }
  }, [isChosen, tenderId]);

  if (!tender) {
    return <aside aria-label="Tender" className={styles.panel} />;
  }
  const { bidId, buyer, closesAt, decision, hasVat, rules, title, url, value } = tender;

  return (
    <aside aria-label="Tender" className={styles.panel} ref={panel}>
      <Link className={styles.back} to={{ search: '' }}>
        <ArrowLeft aria-hidden size={16} />
        All tenders
      </Link>
      <Verdict title={titles[decision]} tone={decisionTones[decision]}>
        {explanations[decision]}
      </Verdict>
      <div className={styles.details}>
        <header>
          <h3>{title}</h3>
          <p className={styles.quiet}>{buyer}</p>
        </header>
        <dl className={styles.facts}>
          <div>
            <dt>Contract value</dt>
            <dd>{value ? `${formatValue(value)}${hasVat ? ' with VAT' : ''}` : 'Not given'}</dd>
          </div>
          <div>
            <dt>Closes</dt>
            <dd>{formatDateTime(closesAt)}</dd>
          </div>
        </dl>
        <TenderRules rules={rules} />
        {startBid.isError && (
          <p className={styles.error} role="alert">
            {startBid.error.message}
          </p>
        )}
        <footer className={styles.links}>
          {bidId ? (
            <Link to={visit?.bidId === bidId ? '/bid' : `/bids/${bidId}`}>
              Open our bid
              <ArrowRight aria-hidden size={15} />
            </Link>
          ) : (
            <Button
              disabled={startBid.isPending}
              kind="main"
              onClick={() => {
                startBid.mutate(tender.id);
              }}
            >
              {startBid.isPending ? 'Starting' : 'Start a bid'}
            </Button>
          )}
          <a href={url} rel="noreferrer" target="_blank">
            Open the notice
            <ExternalLink aria-hidden size={14} />
          </a>
        </footer>
      </div>
    </aside>
  );
}
