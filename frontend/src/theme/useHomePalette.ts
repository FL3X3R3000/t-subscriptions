import { useAppearance } from './Appearance';

const assets = import.meta.glob<string>('../assets/home/{firm-light,classic-dark,classic-light}/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function useHomePalette() {
  const { preferences, scheme } = useAppearance();
  return (key: string, fallback: string) => assets[`../assets/home/${preferences.brand}-${scheme}/${key}.svg`] ?? fallback;
}
