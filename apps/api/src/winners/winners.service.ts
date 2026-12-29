import { Inject, Injectable, Logger } from '@nestjs/common';
import { type AwardedSearch, ContractsFinder } from './contracts-finder.js';
import { DayMemory } from './day-memory.js';
import { type PastWinners, readPastWinners } from './past-winners.js';
import { toSearchWords, yearsAgo } from './search-words.js';

const yearsBack = 6;

@Injectable()
export class WinnersService {
  private readonly logger = new Logger(WinnersService.name);
  private readonly memory = new DayMemory<PastWinners | null>();

  constructor(
    @Inject(ContractsFinder)
    private readonly contractsFinder: Pick<ContractsFinder, 'findAwarded'>,
  ) {}

  async find(rawWords: string): Promise<PastWinners | null> {
    const words = toSearchWords(rawWords);
    try {
      return await this.memory.read(
        words,
        async () => (await this.search(words, `"${words}"`)) ?? (await this.search(words, words)),
      );
    } catch (error) {
      this.logger.warn(`Past winners were not read: ${String(error)}`);
      return null;
    }
  }

  private async search(words: string, keyword: string): Promise<PastWinners | null> {
    const search: AwardedSearch = { keyword, since: yearsAgo(yearsBack) };
    return readPastWinners(words, await this.contractsFinder.findAwarded(search));
  }
}
