import { Inject, Injectable, Logger } from '@nestjs/common';
import { Database } from '../db/database.js';
import { findSavedSearch, type ReadContracts, saveSearch } from './contract-searches.queries.js';
import { type AwardedSearch, ContractsFinder } from './contracts-finder.js';
import { inTime } from './in-time.js';
import { isOld } from './read-time.js';

const longestWaitMs = { withSaved: 8_000, withoutSaved: 20_000 };

@Injectable()
export class ContractSearchesService {
  private readonly logger = new Logger(ContractSearchesService.name);

  constructor(
    private readonly database: Database,
    @Inject(ContractsFinder)
    private readonly contractsFinder: Pick<ContractsFinder, 'findAwarded'>,
  ) {}

  async find(search: AwardedSearch): Promise<ReadContracts | null> {
    const saved = await this.database.asSystem((tx) => findSavedSearch(tx, search));
    if (saved && !isOld(saved.readAt)) {
      return saved;
    }
    const limitMs = saved ? longestWaitMs.withSaved : longestWaitMs.withoutSaved;
    return (await inTime(this.readAndSave(search), limitMs)) ?? saved;
  }

  private async readAndSave(search: AwardedSearch): Promise<ReadContracts | null> {
    try {
      const found = await this.contractsFinder.findAwarded(search);
      const read = { ...found, readAt: new Date() };
      await this.database.asSystem((tx) => saveSearch(tx, search, read));
      return read;
    } catch (error) {
      this.logger.warn(`Public contracts were not read: ${String(error)}`);
      return null;
    }
  }
}
