import { describe, expect, it } from 'vitest';
import { findFileNews } from './file-news.js';

describe('findFileNews', () => {
  it.each([
    'An updated version of Document 1 (Instructions and Information) is published alongside this notice.',
    'A new document was added.',
    'The Pricing Schedules have been amended to correct maintenance frequencies.',
    'A revised ZIP folder has been uploaded.',
    'Schedule 6 - Specification has been updated.',
    'The Council has published Version 1 of its Tender Clarifications Log.',
  ])('finds "%s"', (message) => {
    expect(findFileNews(message)).toEqual([message]);
  });

  it.each([
    'The tender submission deadline has been extended to the 18th January 2027',
    'Price amended at the request of the contractor',
    'Tenderers must send three documents.',
    'Formatting only.',
  ])('finds nothing in "%s"', (message) => {
    expect(findFileNews(message)).toEqual([]);
  });

  it('returns only the sentences about files', () => {
    const message = 'The price now counts for 40%. Please use the revised template.\nThank you.';

    expect(findFileNews(message)).toEqual(['Please use the revised template.']);
  });
});
