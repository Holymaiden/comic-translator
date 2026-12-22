import { isAdUrl } from './ads';
import { expect, test } from 'bun:test';

import { seriesKey } from './url';

test('pages of one series share a key', () => {
  expect(seriesKey('https://a.com/g/7/1/')).toBe('a.com/g/7');
  expect(seriesKey('https://a.com/g/7/12?x=1')).toBe('a.com/g/7');
});

test('ad hosts are recognised, look-alikes are not', () => {
  expect(isAdUrl('https://ads.exoclick.com/x')).toBe(true);
  expect(isAdUrl('https://notexoclick.com/x')).toBe(false);
  expect(isAdUrl('not a url')).toBe(false);
});
