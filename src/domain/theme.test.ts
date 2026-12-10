import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_STORAGE_KEY,
  getThemeMetaColor,
  loadThemePreference,
  resolveThemePreference,
  saveThemePreference,
} from './theme';

describe('theme domain', () => {
  it('resolves explicit light, dark, and system theme preferences accurately', () => {
    assert.equal(resolveThemePreference('light', true), 'light');
    assert.equal(resolveThemePreference('dark', false), 'dark');
    assert.equal(resolveThemePreference('system', true), 'dark');
    assert.equal(resolveThemePreference('system', false), 'light');
  });

  it('persists and loads theme preference safely with fallback to light', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    assert.equal(loadThemePreference(mockStorage), 'light');
    saveThemePreference('dark', mockStorage);
    assert.equal(store.get(THEME_STORAGE_KEY), 'dark');
    assert.equal(loadThemePreference(mockStorage), 'dark');

    store.set(THEME_STORAGE_KEY, 'corrupted-value');
    assert.equal(loadThemePreference(mockStorage), 'light');
  });

  it('returns Obsidian Midnight theme-color for dark mode and brand indigo for light mode', () => {
    assert.equal(getThemeMetaColor('dark'), '#101122');
    assert.equal(getThemeMetaColor('light'), '#5B4BE7');
  });
});
