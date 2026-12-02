import { MantineProvider } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { theme } from './theme';
import './palette.css';

type Appearance = { brand: 'firm' | 'classic'; tone: 'light' | 'dark' | 'system'; lite: boolean };
const defaults: Appearance = { brand: 'firm', tone: 'dark', lite: false };
const key = 't-subscriptions.appearance';
const Context = createContext({ preferences: defaults, setPreferences: (_: Appearance) => {}, reducedMotion: false, scheme: 'dark' });

function readAppearance(): Appearance {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (['firm', 'classic'].includes(data?.brand) && ['light', 'dark', 'system'].includes(data.tone) && typeof data.lite === 'boolean') return data;
  } catch { /* Optional local preferences. */ }
  return defaults;
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preferences, update] = useState(readAppearance);
  const dark = useMediaQuery('(prefers-color-scheme: dark)', true, { getInitialValueInEffect: false });
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', false, { getInitialValueInEffect: false });
  const scheme = preferences.tone === 'system' ? dark ? 'dark' : 'light' : preferences.tone;
  function setPreferences(value: Appearance) {
    update(value);
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Optional local preferences. */ }
  }
  return <Context.Provider value={{ preferences, setPreferences, reducedMotion: reduced || preferences.lite, scheme }}>
    <MantineProvider theme={theme} forceColorScheme={scheme} cssVariablesSelector=":root">
      {children}
    </MantineProvider>
  </Context.Provider>;
}

export const useAppearance = () => useContext(Context);
