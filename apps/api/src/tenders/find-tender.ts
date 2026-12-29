import { Injectable } from '@nestjs/common';

const recordsUrl = 'https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages';

@Injectable()
export class FindTender {
  async readRecord(tenderId: string): Promise<unknown> {
    const response = await fetch(`${recordsUrl}/${tenderId}`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error(`Find a Tender answered with status ${response.status}`);
    }
    return response.json();
  }
}
