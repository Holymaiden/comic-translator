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

  test('recent addresses: newest first, unique, at most eight', () => {
    for (let i = 0; i < 10; i++) state().addRecent(`https://a.com/${i}`);
    state().addRecent('https://a.com/5');
    expect(state().recent).toHaveLength(8);
    expect(state().recent[0]).toBe('https://a.com/5');
    expect(new Set(state().recent).size).toBe(8);
  });

  test('automatic translation toggles per site', () => {
    state().toggleAutoHost('a.com');
    expect(state().autoHosts).toEqual(['a.com']);
    state().toggleAutoHost('a.com');
    expect(state().autoHosts).toEqual([]);
  });
});
