import { describe, expect, test } from 'bun:test';

import { applyGlossary, groupLines } from './group-lines';

const line = (text: string, left: number, top: number, width = 20, height = 100) => ({ text, left, top, width, height });

describe('groupLines', () => {
  test('joins the columns of one bubble, right to left', () => {
    const [group, ...rest] = groupLines([line('世界', 100, 50), line('又去', 130, 50)]);
    expect(rest).toEqual([]);
    expect(group).toEqual({ text: '又去世界', left: 100, top: 50, right: 150, bottom: 150 });
  });

  test('keeps distant bubbles apart and reads horizontal rows top down', () => {
    const groups = groupLines([
      line('二', 0, 24, 100, 20),
      line('一', 0, 0, 100, 20),
      line('三', 500, 500),
    ]);
    expect(groups.map((g) => g.text)).toEqual(['一二', '三']);
  });

  test('a line that bridges two groups merges them', () => {
    expect(groupLines([line('右', 160, 0), line('左', 100, 0), line('中', 130, 0)]).map((g) => g.text)).toEqual(['右中左']);
  });

  test('drops text without Japanese or Chinese characters', () => {
    expect(groupLines([line('12', 0, 0), line('www', 300, 300)])).toEqual([]);
  });
});

describe('applyGlossary', () => {
  test('replaces names, longest first, and ignores broken lines', () => {
    expect(applyGlossary('桐人呢？', '桐=Tong\n桐人 = Kirito\nrusak\n=x')).toBe(' Kirito 呢？');
  });
});

test('furigana is left out of the text but stays inside the box', () => {
  const [bubble] = groupLines([
    { text: '漢字', left: 100, top: 0, width: 40, height: 100 },
    { text: 'かんじ', left: 142, top: 0, width: 14, height: 80 },
  ]);
  expect(bubble.text).toBe('漢字');
  expect(bubble.right).toBe(156);
});
