import { useAppearance } from '../../theme/Appearance';

const assets = import.meta.glob<string>('../../assets/entry/{firm-light,classic-dark,classic-light}/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function useEntryPalette() {
  const { preferences, scheme } = useAppearance();
  const palette = `${preferences.brand}-${scheme}`;
  return (key: string, fallback: string) => assets[`../../assets/entry/${palette}/${key}.svg`] ?? fallback;
}
