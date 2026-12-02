/**
 * The text of a menu (MH-10, its rules are in domain/menu.js) as the emails show it: the formatting is the
 * one the pages show (client/src/lib/menuText.js). Pure functions.
 *   parseMenu(menu)    its lines: [{ kind: 'line' | 'item' | 'sub' | 'blank', runs: [{ text, bold, italic }] }]
 *   menuLines(menu)    the lines for a plain text email, without bold and italic
 */
const ITEM = /^- (.*)$/;
const SUB_ITEM = /^ {2,}- (.*)$/;
const STARS = /^\*+$/;

// The stars with no partner, as indexes of `parts`: they are text, not formatting.
const loneStars = (parts) => {
  const lone = new Set();
  for (let attempt = 0; attempt < parts.length; attempt += 1) {
    let bold = -1;
    let italic = -1;
    parts.forEach((part, index) => {
      if (lone.has(index) || !STARS.test(part)) return;
      if (part.length !== 2) italic = italic === -1 ? index : -1;
      if (part.length >= 2) bold = bold === -1 ? index : -1;
    });
    const unmatched = Math.max(bold, italic);
    if (unmatched === -1) break;
    lone.add(unmatched);
  }
  return lone;
};

// The runs of one line: one star switches italic, two bold, three both.
const parseRuns = (line) => {
  const parts = line.split(/(\*{1,3})/).filter((part) => part !== '');
  const lone = loneStars(parts);
  const runs = [];
  let bold = false;
  let italic = false;
  parts.forEach((part, index) => {
    if (STARS.test(part) && !lone.has(index)) {
      if (part.length !== 2) italic = !italic;
      if (part.length >= 2) bold = !bold;
      return;
    }
    runs.push({ text: part, bold, italic });
  });
  return runs;
};

export const parseMenu = (menu) => menu.split('\n').map((line) => {
  const sub = SUB_ITEM.exec(line);
  if (sub) return { kind: 'sub', runs: parseRuns(sub[1]) };
  const item = ITEM.exec(line);
  if (item) return { kind: 'item', runs: parseRuns(item[1]) };
  if (line.trim() === '') return { kind: 'blank', runs: [] };
  return { kind: 'line', runs: parseRuns(line.trim()) };
});

const PREFIX = { line: '', blank: '', item: '- ', sub: '  - ' };

export const menuLines = (menu) => parseMenu(menu).map(
  ({ kind, runs }) => `${PREFIX[kind]}${runs.map((run) => run.text).join('')}`,
);
