import { beforeEach, describe, expect, mock, test } from 'bun:test';

mock.module('expo-sqlite/kv-store', () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {}, getAllKeys: async () => [] },
}));

const { useSettings, quotaDay } = await import('./settings');
const state = () => useSettings.getState();

describe('settings', () => {
  beforeEach(() => useSettings.setState({ dailyBudget: 2, usage: { day: '', count: 0 }, recent: [], autoHosts: [] }));

  test('daily budget stops at the limit and resets on a new day', () => {
    expect([state().spend(), state().spend(), state().spend()]).toEqual([true, true, false]);
    useSettings.setState({ usage: { day: '2000-01-01', count: 2 } });
    expect(state().spend()).toBe(true);
    expect(state().usage).toEqual({ day: quotaDay(), count: 1 });
  });

  test('recent addresses: newest first, one per series, at most eight', () => {
    for (let i = 0; i < 10; i++) state().addRecent(`https://a.com/series-${i}/1`);
    state().addRecent('https://a.com/series-5/2');
    expect(state().recent).toHaveLength(8);
    expect(state().recent[0]).toBe('https://a.com/series-5/2');
    expect(state().recent).not.toContain('https://a.com/series-5/1');
  });

  test('learned names keep the first spelling and skip junk', () => {
    state().learnNames('a.com/s', ['桐人=Kirito', 'x', '亞絲娜=Asuna']);
    state().learnNames('a.com/s', ['桐人=Tong']);
    expect(state().learnedNames['a.com/s']).toBe('桐人=Kirito\n亞絲娜=Asuna');
  });

  test('automatic translation toggles per site', () => {
    state().toggleAutoHost('a.com');
    expect(state().autoHosts).toEqual(['a.com']);
    state().toggleAutoHost('a.com');
    expect(state().autoHosts).toEqual([]);
  });
});
