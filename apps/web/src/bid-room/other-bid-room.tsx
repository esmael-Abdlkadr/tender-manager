import { useOtherBid } from '../bid/use-bid';
import { BidRoom } from './bid-room';
import styles from './bid-room.module.css';

export function OtherBidRoom() {
  const { bid, error } = useOtherBid();
  if (bid) {
    return <BidRoom key={bid.id} />;
  }
  return (
    <p className={styles.loading} role="status">
      {error ? `This bid cannot be shown. ${error.message}` : 'Loading the bid.'}
    </p>
  );
}
