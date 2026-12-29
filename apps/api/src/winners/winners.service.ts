import { Inject, Injectable } from '@nestjs/common';
import { ContractSearchesService } from './contract-searches.service.js';
import { hasEnough, type PastWinners, readPastWinners } from './past-winners.js';
import { listPublishedPeriods, type Period, toPeriod } from './period.js';
import { findOldest } from './read-time.js';
import { toSearchWords } from './search-words.js';

@Injectable()
export class WinnersService {
  constructor(
    @Inject(ContractSearchesService)
    private readonly searches: Pick<ContractSearchesService, 'find'>,
  ) {}

  async find(rawWords: string, period = toPeriod(null, null)): Promise<PastWinners | null> {
    const words = toSearchWords(rawWords);
    const exact = await this.search(words, `"${words}"`, period);
    return exact && !hasEnough(exact) ? this.search(words, words, period) : exact;
  }

  private async search(
    words: string,
    keyword: string,
    period: Period,
  ): Promise<PastWinners | null> {
    const published = listPublishedPeriods(period);
    const answers = await Promise.all(
      published.map((part) => this.searches.find({ keyword, ...part })),
    );
    const results = answers.filter((answer) => answer !== null);
    return results.length < published.length
      ? null
      : readPastWinners(words, period, {
          contracts: results.flatMap(({ contracts }) => contracts),
          total: results.reduce((sum, { total }) => sum + total, 0),
          readAt: findOldest(results.map(({ readAt }) => readAt)),
        });
  }
}
