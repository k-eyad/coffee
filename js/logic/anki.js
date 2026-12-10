// Vocabulary export for Anki (SPEC §6.4): UTF-8 CSV with the fields front, back, example, tags.
// The # lines are Anki's import headers (read since Anki 2.1.55; older importers skip lines that
// start with #): comma separator, plain text, the column names and which column holds the tags.

export const ANKI_HEADER = [
  '#separator:comma',
  '#html:false',
  '#columns:Front,Back,Example,Tags',
  '#tags column:4',
];

// RFC 4180 quoting. A field starting with # is quoted too, so Anki never takes its line for a header.
export function csvField(value) {
  const text = String(value ?? '');
  return /[",\r\n]|^#/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// Anki tags are separated by spaces, so a tag cannot contain one.
const ankiTags = (tags) => (tags ?? []).map((tag) => String(tag).trim().replace(/\s+/g, '_')).filter(Boolean).join(' ');

export function vocabCsv(cards) {
  const rows = cards
    .filter((card) => !card.deletedAt)
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .map((card) => [card.term, card.meaningAr, card.example, ankiTags(card.tags)].map(csvField).join(','));
  return [...ANKI_HEADER, ...rows].join('\n') + '\n';
}

export const vocabFileName = (day) => `coffee-vocab-${day}.csv`;
