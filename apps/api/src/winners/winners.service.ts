import { Inject, Injectable, Logger } from '@nestjs/common';
import { ContractsFinder } from './contracts-finder.js';
import { DayMemory } from './day-memory.js';
import { hasEnough, type PastWinners, readPastWinners } from './past-winners.js';
import { listPublishedPeriods, type Period, toPeriod } from './period.js';
import { toSearchWords } from './search-words.js';

const contractsPerSearch = 300;

@Injectable()
export class WinnersService {
  private readonly logger = new Logger(WinnersService.name);
  private readonly memory = new DayMemory<PastWinners>();

  constructor(
    @Inject(ContractsFinder)
    private readonly contractsFinder: Pick<ContractsFinder, 'findAwarded'>,
  ) {}

  async find(rawWords: string, period = toPeriod(null, null)): Promise<PastWinners | null> {
    const words = toSearchWords(rawWords);
    try {
      return await this.memory.read(`${words} ${period.since} ${period.until}`, async () => {
        const exact = await this.search(words, `"${words}"`, period);
        return hasEnough(exact) ? exact : this.search(words, words, period);
      });
    } catch (error) {
      this.logger.warn(`Past winners were not read: ${String(error)}`);
      return null;
    }
  }

  private async search(words: string, keyword: string, period: Period): Promise<PastWinners> {
    const results = await Promise.all(
      listPublishedPeriods(period).map((published) =>
        this.contractsFinder.findAwarded({ keyword, ...published, size: contractsPerSearch }),
      ),
    );
    return readPastWinners(words, period, {
      contracts: results.flatMap(({ contracts }) => contracts),
      total: results.reduce((sum, { total }) => sum + total, 0),
    });
  }
}
