import { Inject, Injectable, Logger } from '@nestjs/common';
import { ContractsFinder } from './contracts-finder.js';
import { type PastWinners, readPastWinners } from './past-winners.js';

const yearsBack = 6;
const rememberMs = 24 * 3_600_000;

type Remembered = { until: number; winners: PastWinners | null };

@Injectable()
export class WinnersService {
  private readonly logger = new Logger(WinnersService.name);
  private readonly remembered = new Map<string, Remembered>();

  constructor(
    @Inject(ContractsFinder)
    private readonly contractsFinder: Pick<ContractsFinder, 'findAwarded'>,
  ) {}

  async find(rawWords: string): Promise<PastWinners | null> {
    const words = rawWords
      .replaceAll(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .toLowerCase();
    const known = this.remembered.get(words);
    if (known && known.until > Date.now()) {
      return known.winners;
    }
    try {
      const winners = (await this.search(words, `"${words}"`)) ?? (await this.search(words, words));
      this.remembered.set(words, { until: Date.now() + rememberMs, winners });
      return winners;
    } catch (error) {
      this.logger.warn(`Past winners were not read: ${String(error)}`);
      return null;
    }
  }

  private async search(words: string, keyword: string): Promise<PastWinners | null> {
    const since = new Date();
    since.setFullYear(since.getFullYear() - yearsBack);
    return readPastWinners(words, await this.contractsFinder.findAwarded(keyword, since));
  }
}
