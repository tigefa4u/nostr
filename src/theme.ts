import { createTheme, type Theme } from '@mui/material/styles';
import { enUS, idID } from '@mui/material/locale';
import type { Language } from './localization/types';

const cobalt = '#1E4ED8';
const gold = '#F4C95D';

const sharedTypography = {
  fontFamily: '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif',
  h1: { fontFamily: '"Newsreader Variable", Newsreader, Georgia, serif', fontWeight: 500, letterSpacing: '-0.02em' },
  h2: { fontFamily: '"Newsreader Variable", Newsreader, Georgia, serif', fontWeight: 500, letterSpacing: '-0.02em' },
  h3: { fontFamily: '"Newsreader Variable", Newsreader, Georgia, serif', fontWeight: 500, letterSpacing: '-0.01em' },
  button: { textTransform: 'none' as const, fontWeight: 650, letterSpacing: 0 },
} as const;

export function createAppTheme(mode: 'light' | 'dark', language: Language = 'id'): Theme {
  const light = mode === 'light';
  return createTheme(
    {
    palette: {
      mode,
      primary: { main: light ? cobalt : '#8CA6FF', contrastText: light ? '#fff' : '#0B1220' },
      secondary: { main: gold },
      background: {
        default: light ? '#EDF1F6' : '#0A0F16',
        paper: light ? '#FBFCFE' : '#101823',
      },
      text: {
        primary: light ? '#141B26' : '#E9EFF7',
        secondary: light ? '#5B6879' : '#9AA9BC',
      },
      divider: light ? '#D9E1EB' : '#22303F',
      error: { main: light ? '#B42318' : '#FF8A80' },
    },
    shape: { borderRadius: 14 },
    typography: sharedTypography,
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: light ? '#EDF1F6' : '#0A0F16' },
          '::selection': { background: light ? 'rgba(30,78,216,.18)' : 'rgba(140,166,255,.3)' },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 999, paddingInline: 18, paddingBlock: 8, fontSize: '0.9rem' },
          contained: { boxShadow: 'none' },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { borderRadius: 999 } },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 650,
            fontSize: '0.92rem',
            minHeight: 52,
            color: light ? '#5B6879' : '#9AA9BC',
            '&.Mui-selected': { color: light ? '#141B26' : '#E9EFF7' },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: { height: 3, borderRadius: 3, backgroundColor: light ? cobalt : '#8CA6FF' },
        },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            backgroundColor: light ? '#FFFFFF' : '#0D151F',
            '& fieldset': { borderColor: light ? '#D9E1EB' : '#22303F' },
          },
        },
      },
      MuiTooltip: {
        defaultProps: { arrow: true },
        styleOverrides: {
          tooltip: {
            backgroundColor: light ? '#141B26' : '#E9EFF7',
            color: light ? '#F5F8FC' : '#0A0F16',
            fontSize: '0.75rem',
            borderRadius: 8,
          },
          arrow: { color: light ? '#141B26' : '#E9EFF7' },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { backgroundColor: light ? 'rgba(20,27,38,.07)' : 'rgba(233,239,247,.08)' },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            border: `1px solid ${light ? '#D9E1EB' : '#22303F'}`,
            borderRadius: 12,
            marginTop: 6,
            minWidth: 168,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 999, fontWeight: 600 },
        },
      },
    },
    },
    language === 'en' ? enUS : idID,
  );
}

export const lightTheme = createAppTheme('light');
export const darkTheme = createAppTheme('dark');
