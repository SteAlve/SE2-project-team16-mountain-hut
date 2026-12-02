import { describe, expect, it } from 'vitest';
import { menuLines, parseMenu } from '../../src/domain/menuText.js';

describe('parseMenu', () => {
  it('reads lines, items, sub-items and empty lines', () => {
    expect(parseMenu('Dinner\n- Soup\n  - hot\n\nBread').map(({ kind }) => kind))
      .toEqual(['line', 'item', 'sub', 'blank', 'line']);
  });

  it('reads bold, italic and both', () => {
    expect(parseMenu('**Dinner** with *wine* ***inside***')[0].runs).toEqual([
      { text: 'Dinner', bold: true, italic: false },
      { text: ' with ', bold: false, italic: false },
      { text: 'wine', bold: false, italic: true },
      { text: ' ', bold: false, italic: false },
      { text: 'inside', bold: true, italic: true },
    ]);
  });

  it('keeps a star with no partner as a star', () => {
    expect(menuLines('Soup * of the day')).toEqual(['Soup * of the day']);
    expect(menuLines('**Dinner** *')).toEqual(['Dinner *']);
  });
});

describe('menuLines', () => {
  it('keeps the list and leaves out bold and italic', () => {
    expect(menuLines('**Dinner**\n- Polenta with\n  - mushrooms *(vegetarian)*')).toEqual([
      'Dinner', '- Polenta with', '  - mushrooms (vegetarian)',
    ]);
  });
});
