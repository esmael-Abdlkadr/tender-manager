const fileWord =
  /\b(documents?|files?|folders?|attachments?|append(?:ix|ices)|annex(?:es)?|schedules?|specifications?|spreadsheets?|workbooks?|templates?|logs?)\b/i;
const changeWord =
  /\b(add(?:ed|itional)|amend\w*|correct\w*|new|publish\w*|replace\w*|re-?issue\w*|revis\w*|supersede\w*|updated?|upload\w*)\b/i;

export function findFileNews(message: string): string[] {
  return message
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => fileWord.test(sentence) && changeWord.test(sentence));
}
