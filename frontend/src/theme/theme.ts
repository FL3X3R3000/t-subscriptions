import { createTheme, type MantineColorsTuple } from '@mantine/core';

const mint: MantineColorsTuple = [
  '#e5fff9', '#cbf9ef', '#9bf3e0', '#77eed6', '#51e6c8',
  '#38d6b7', '#25c0a3', '#149a85', '#087967', '#00584b',
];
const dark: MantineColorsTuple = [
  '#f4f7f9', '#a5b0b7', '#8e9da5', '#63727a', '#46535b',
  '#354047', '#292f33', '#202629', '#101315', '#0b0e10',
];

export const theme = createTheme({
  colors: { mint, dark },
  primaryColor: 'mint',
  primaryShade: { light: 8, dark: 4 },
  autoContrast: true,
  defaultRadius: 'md',
  fontFamily: 'Inter, system-ui, sans-serif',
});
