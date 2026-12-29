import type { Bid } from '@tender/contract';
import { formatDateTime, type TitledSources, toPlainText } from '@tender/text';
import { Document, HeadingLevel, type IStylesOptions, Packer, Paragraph } from 'docx';

export type WordFile = { name: string; content: Buffer };

const black = '000000';

const plainStyles: IStylesOptions = {
  default: {
    document: { run: { font: 'Arial', size: '11pt' } },
    title: {
      run: { bold: true, color: black, size: '20pt' },
      paragraph: { spacing: { after: 120 } },
    },
    heading2: { run: { bold: true, color: black, size: '12pt' } },
  },
};

export async function writeWordFile(bid: Bid): Promise<WordFile> {
  const { buyer, facts, notice, promises, rules, title } = bid;
  const sources: TitledSources = new Map([...rules, ...facts].map((source) => [source.id, source]));

  const document = new Document({
    title: `${title}, ${buyer}`,
    creator: 'Tender Manager',
    styles: plainStyles,
    sections: [
      {
        children: [
          new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
          new Paragraph(`Our answers for ${buyer}`),
          new Paragraph({
            text: `Notice ${notice.id}, closes ${formatDateTime(notice.closesAt)}`,
            spacing: { after: 240 },
          }),
          ...promises.flatMap(({ wording }) => [
            new Paragraph({
              text: rules
                .filter(({ id }) => id in wording.sourceVersions)
                .map((rule) => rule.title)
                .join(', '),
              heading: HeadingLevel.HEADING_2,
            }),
            new Paragraph({
              text: toPlainText(wording.sentence, sources),
              spacing: { after: 160 },
            }),
          ]),
          new Paragraph('This is a demo. The facts about our company are test data.'),
        ],
      },
    ],
  });

  return { name: `${title}, ${buyer}.docx`, content: await Packer.toBuffer(document) };
}
