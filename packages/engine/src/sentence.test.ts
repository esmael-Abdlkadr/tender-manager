import { describe, expect, it } from 'vitest';
import { sourcesOfSentence, splitSentence, typedNumbers } from './sentence.js';

describe('a sentence with places for facts', () => {
  const sentence = 'Our score is {credit-score}, for {price}.';

  it('splits into text and sources', () => {
    expect(splitSentence(sentence)).toEqual([
      { kind: 'text', text: 'Our score is ' },
      { kind: 'source', sourceId: 'credit-score' },
      { kind: 'text', text: ', for ' },
      { kind: 'source', sourceId: 'price' },
      { kind: 'text', text: '.' },
    ]);
  });

  it.each(['{our price}', '{ price }', '{}'])('sees %s as a source that is not there', (place) => {
    expect(sourcesOfSentence(`We ask ${place}.`)).toEqual([place.slice(1, -1)]);
  });

  it('knows its sources', () => {
    expect(sourcesOfSentence(sentence)).toEqual(['credit-score', 'price']);
  });

  it.each([
    [sentence, []],
    ['We pass all five limits. See {item-2}.', []],
    ['Our price is 230,000 GBP until 22/01/2027.', ['230,000', '22/01/2027']],
    ['We reply in 4 hours, 99.9% of the time.', ['4', '99.9']],
    ['Our price is ２００ or two hundred thousand pounds.', ['２００', 'hundred', 'thousand']],
  ])('finds the typed numbers in "%s"', (text, numbers) => {
    expect(typedNumbers(text)).toEqual(numbers);
  });
});
