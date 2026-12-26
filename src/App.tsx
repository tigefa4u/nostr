import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Alert,
  Box,
  Button,
  CssBaseline,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Paper,
  Snackbar,
  TextField,
  ThemeProvider,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import TravelExploreRoundedIcon from '@mui/icons-material/TravelExploreRounded';
import TravelExploreOutlinedIcon from '@mui/icons-material/TravelExploreOutlined';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import BookmarkBorderRoundedIcon from '@mui/icons-material/BookmarkBorderRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import SettingsBrightnessRoundedIcon from '@mui/icons-material/SettingsBrightnessRounded';
import TranslateRoundedIcon from '@mui/icons-material/TranslateRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloudDownloadRoundedIcon from '@mui/icons-material/CloudDownloadRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import TagRoundedIcon from '@mui/icons-material/TagRounded';
import type { MetaResponse, NoteImage } from './shared/types';
import { createAppTheme } from './theme';
import { LocalizationProvider, useLocalization } from './localization/LocalizationContext';
import { RouterProvider, useRouter } from './lib/router';
import { fetchGlobalProfile, fetchMeta } from './lib/api';
import { compactNumber } from './lib/format';
import { NostrProvider } from './lib/nostrClient';
import { NostrAccount } from './components/NostrAccount';
import { Brand } from './components/Brand';
import { InitialAvatar } from './components/Avatar';
import { Lightbox } from './components/Lightbox';
import { PageHeader } from './components/FeedStates';
import { HomeView } from './views/HomeView';
import { ExploreView } from './views/ExploreView';
import { SavedView } from './views/SavedView';
import { NoteDetailView } from './views/NoteDetailView';
import { ProfileView } from './views/ProfileView';
import { ArchiveView } from './views/ArchiveView';
import { DashboardView } from './views/DashboardView';

/* -------------------------------------------------------------------------- */
/*                                  Tema                                      */
/* -------------------------------------------------------------------------- */

type ModePref = 'system' | 'light' | 'dark';
const MODE_KEY = 'catatan.theme';

interface ModeValue {
  pref: ModePref;
  resolved: 'light' | 'dark';
  cycle: () => void;
}

const ModeContext = createContext<ModeValue | null>(null);

function readModePref(): ModePref {
  try {
    const value = localStorage.getItem(MODE_KEY);
    if (value === 'light' || value === 'dark' || value === 'system') return value;
  } catch {
    // localStorage bisa diblokir; gunakan bawaan.
  }
  return 'system';
}

function useMode(): ModeValue {
  const value = useContext(ModeContext);
  if (!value) throw new Error('useMode harus dipakai di dalam ModeProvider');
  return value;
}

function ModeIcon() {
  const { pref } = useMode();
  if (pref === 'light') return <LightModeOutlinedIcon sx={{ fontSize: 20 }} />;
  if (pref === 'dark') return <DarkModeOutlinedIcon sx={{ fontSize: 20 }} />;
  return <SettingsBrightnessRoundedIcon sx={{ fontSize: 20 }} />;
}

function ModeButton({ size = 'medium' }: { size?: 'small' | 'medium' }) {
  const { pref, cycle } = useMode();
  const { t } = useLocalization();
  const theme = useTheme();
  return (
    <Tooltip title={t('shell.theme.tooltip', { current: t(`shell.theme.current.${pref}`) })} placement="top">
      <IconButton
        size={size}
        aria-label={t('shell.theme.aria')}
        onClick={cycle}
        sx={{
          color: 'text.secondary',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
        }}
      >
        <ModeIcon />
      </IconButton>
    </Tooltip>
  );
}

function LanguageButton({ size = 'medium' }: { size?: 'small' | 'medium' }) {
  const { language, setLanguage, t } = useLocalization();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const theme = useTheme();
  const open = Boolean(anchorEl);
  const current = t(language === 'id' ? 'shell.language.id' : 'shell.language.en');

  return (
    <>
      <Tooltip title={t('shell.language.tooltip', { current })} placement="top">
        <IconButton
          size={size}
          aria-label={t('shell.language.aria')}
          aria-haspopup="menu"
          aria-expanded={open ? 'true' : undefined}
          onClick={(event) => setAnchorEl(event.currentTarget)}
          sx={{
            color: 'text.secondary',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
          }}
        >
          <TranslateRoundedIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={() => setAnchorEl(null)}
        MenuListProps={{ 'aria-label': t('shell.language.menuAria') }}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {(['id', 'en'] as const).map((option) => (
          <MenuItem
            key={option}
            selected={language === option}
            onClick={() => {
              setLanguage(option);
              setAnchorEl(null);
            }}
            sx={{ gap: 1, minWidth: 180, fontWeight: language === option ? 700 : 500 }}
          >
            {t(option === 'id' ? 'shell.language.id' : 'shell.language.en')}
            {language === option ? <CheckRoundedIcon sx={{ fontSize: 17, ml: 'auto', color: 'primary.main' }} /> : null}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                                 Rute                                       */
/* -------------------------------------------------------------------------- */

type RouteName = 'home' | 'explore' | 'saved' | 'note' | 'profile' | 'archive' | 'dashboard' | 'notfound';

interface ParsedRoute {
  name: RouteName;
  noteId?: string;
  q: string;
  tag: string;
}

function parseRoute(pathWithSearch: string): ParsedRoute {
  const url = new URL(pathWithSearch, window.location.origin);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const q = (url.searchParams.get('q') ?? '').slice(0, 120);
  const tag = (url.searchParams.get('tag') ?? '').replace(/^#/, '').slice(0, 40);
  if (pathname === '/' || pathname === '/beranda') return { name: 'home', q, tag };
  if (pathname === '/jelajah') return { name: 'explore', q, tag };
  if (pathname === '/disimpan') return { name: 'saved', q, tag };
  if (pathname === '/arsip') return { name: 'archive', q, tag };
  if (pathname === '/dashboard') return { name: 'dashboard', q, tag };
  if (pathname === '/tigefa' || pathname === '/profil') return { name: 'profile', q, tag };
  const noteMatch = pathname.match(/^\/catatan\/([^/]+)$/);
  if (noteMatch) {
    try {
      return { name: 'note', noteId: decodeURIComponent(noteMatch[1]), q, tag };
    } catch {
      return { name: 'notfound', q, tag };
    }
  }
  return { name: 'notfound', q, tag };
}

/* -------------------------------------------------------------------------- */
/*                              Kerangka aplikasi                             */
/* -------------------------------------------------------------------------- */

const railLinkSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 1.6,
  width: '100%',
  minHeight: 48,
  px: { md: 1.5, lg: 1.75 },
  py: 1,
  borderRadius: 3,
  fontWeight: 650,
  fontSize: '0.96rem',
  color: 'text.secondary',
  transition: 'background-color .16s ease, color .16s ease',
  '& svg': { fontSize: 23 },
  '&:hover': { bgcolor: 'action.hover', color: 'text.primary' },
} as const;

function RailLink({
  to,
  label,
  active,
  icon,
}: {
  to: string;
  label: string;
  active: boolean;
  icon: ReactNode;
}) {
  const theme = useTheme();
  const { navigate } = useRouter();
  return (
    <Tooltip title={label} placement="right">
      <Box
        component="button"
        type="button"
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        onClick={() => navigate(to)}
        sx={{
          ...railLinkSx,
          border: 0,
          cursor: 'pointer',
          fontFamily: 'inherit',
          textAlign: 'left',
          justifyContent: { md: 'center', lg: 'flex-start' },
          bgcolor: active ? alpha(theme.palette.primary.main, theme.palette.mode === 'light' ? 0.09 : 0.16) : 'transparent',
          color: active ? 'primary.main' : 'text.secondary',
          '&:hover': {
            bgcolor: active
              ? alpha(theme.palette.primary.main, theme.palette.mode === 'light' ? 0.12 : 0.2)
              : 'action.hover',
            color: active ? 'primary.main' : 'text.primary',
          },
        }}
      >
        {icon}
        <Box component="span" sx={{ display: { md: 'none', lg: 'inline' } }}>
          {label}
        </Box>
      </Box>
    </Tooltip>
  );
}

function LeftRail({
  meta,
  routeName,
  onCompose,
}: {
  meta: MetaResponse;
  routeName: RouteName;
  onCompose: () => void;
}) {
  const { navigate } = useRouter();
  const { t } = useLocalization();

  return (
    <Box
      component="aside"
      sx={{
        display: { xs: 'none', md: 'flex' },
        flexDirection: 'column',
        width: { md: 86, lg: 252 },
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        height: '100vh',
        px: { md: 1.25, lg: 2 },
        py: 2.4,
      }}
    >
      <Box sx={{ px: { md: 0, lg: 1.2 }, mb: 3, display: 'flex', justifyContent: { md: 'center', lg: 'flex-start' } }}>
        <Box sx={{ display: { md: 'block', lg: 'none' } }}>
          <Brand compact />
        </Box>
        <Box sx={{ display: { md: 'none', lg: 'block' } }}>
          <Brand />
        </Box>
      </Box>

      <Box component="nav" aria-label={t('shell.nav.mainAria')} sx={{ display: 'flex', flexDirection: 'column', gap: 0.65 }}>
        <RailLink to="/" label={t('shell.nav.home')} active={routeName === 'home'} icon={routeName === 'home' ? <HomeRoundedIcon /> : <HomeOutlinedIcon />} />
        <RailLink to="/jelajah" label={t('shell.nav.explore')} active={routeName === 'explore'} icon={routeName === 'explore' ? <TravelExploreRoundedIcon /> : <TravelExploreOutlinedIcon />} />
        <RailLink to="/disimpan" label={t('shell.nav.saved')} active={routeName === 'saved'} icon={routeName === 'saved' ? <BookmarkRoundedIcon /> : <BookmarkBorderRoundedIcon />} />
        <RailLink to="/dashboard" label={t('shell.nav.dashboard')} active={routeName === 'dashboard'} icon={routeName === 'dashboard' ? <DashboardRoundedIcon /> : <DashboardOutlinedIcon />} />
        <RailLink to="/tigefa" label={t('shell.nav.profile')} active={routeName === 'profile'} icon={routeName === 'profile' ? <PersonRoundedIcon /> : <PersonOutlineRoundedIcon />} />
      </Box>

      <Button
        variant="contained"
        onClick={onCompose}
        aria-label={t('shell.compose.aria')}
        startIcon={<EditRoundedIcon />}
        sx={{
          mt: 2.4,
          mx: 'auto',
          width: { md: 50, lg: '100%' },
          minWidth: 0,
          height: { md: 50, lg: 46 },
          px: { md: 0, lg: 2 },
          borderRadius: { md: '16px', lg: 99 },
          '& .MuiButton-startIcon': { m: { md: 0, lg: '-4px 8px 0 0' } },
        }}
      >
        <Box component="span" sx={{ display: { md: 'none', lg: 'inline' } }}>
          {t('shell.compose.action')}
        </Box>
      </Button>

      <Box sx={{ flex: 1 }} />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.3, alignItems: 'stretch' }}>
        <Box sx={{ display: { md: 'none', lg: 'block' } }}>
          <NostrAccount />
        </Box>
        <Box sx={{ display: { md: 'flex', lg: 'none' }, justifyContent: 'center' }}>
          <NostrAccount compact />
        </Box>
        <RailLink to="/arsip" label={t('shell.nav.archive')} active={routeName === 'archive'} icon={routeName === 'archive' ? <Inventory2RoundedIcon /> : <Inventory2OutlinedIcon />} />

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: { md: 'center', lg: 'space-between' },
            gap: 1,
            pt: 1.4,
            mt: 0.3,
            borderTop: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box
            component="button"
            type="button"
            onClick={() => navigate('/tigefa')}
            aria-label={t('shell.profile.namedAria', { name: meta.profile.name })}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.1,
              minWidth: 0,
              p: 0.6,
              border: 0,
              borderRadius: 3,
              bgcolor: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              fontFamily: 'inherit',
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <InitialAvatar name={meta.profile.name} size={38} src={meta.profile.picture} />
            <Box sx={{ display: { md: 'none', lg: 'block' }, minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.3 }}>
                {meta.profile.name}
              </Typography>
              <Typography noWrap sx={{ color: 'text.secondary', fontSize: '0.77rem', lineHeight: 1.3 }}>
                @{meta.profile.handle}
              </Typography>
            </Box>
          </Box>
          <Box sx={{ display: { md: 'none', lg: 'flex' }, alignItems: 'center', gap: 0.7 }}>
            <LanguageButton size="small" />
            <ModeButton size="small" />
          </Box>
        </Box>
        <Box sx={{ display: { md: 'flex', lg: 'none' }, justifyContent: 'center', gap: 0.7 }}>
          <LanguageButton size="small" />
          <ModeButton size="small" />
        </Box>
      </Box>

      <Typography sx={{ display: { md: 'none', lg: 'block' }, mt: 1.8, px: 1.2, color: 'text.secondary', fontSize: '0.69rem', lineHeight: 1.55 }}>
        {t('shell.footer')}
      </Typography>
    </Box>
  );
}

function MobileTopBar({
  profileName,
  profilePicture,
  routeName,
}: {
  profileName: string;
  profilePicture?: string;
  routeName: RouteName;
}) {
  const { navigate } = useRouter();
  const { t } = useLocalization();
  const theme = useTheme();
  return (
    <Box
      component="header"
      sx={{
        display: { xs: 'flex', md: 'none' },
        position: 'sticky',
        top: 0,
        zIndex: 20,
        height: 52,
        px: 2,
        alignItems: 'center',
        gap: 0.6,
        bgcolor: alpha(theme.palette.background.paper, 0.9),
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Brand />
      <Box sx={{ flex: 1 }} />
      <Tooltip title={t('shell.dashboard.tooltip')}>
        <IconButton size="small" aria-label={t('shell.dashboard.aria')} onClick={() => navigate('/dashboard')} sx={{ color: routeName === 'dashboard' ? 'primary.main' : 'text.secondary' }}>
          <DashboardOutlinedIcon sx={{ fontSize: 21 }} />
        </IconButton>
      </Tooltip>
      <Tooltip title={t('shell.archive.tooltip')}>
        <IconButton size="small" aria-label={t('shell.archive.aria')} onClick={() => navigate('/arsip')} sx={{ color: 'text.secondary' }}>
          <Inventory2OutlinedIcon sx={{ fontSize: 21 }} />
        </IconButton>
      </Tooltip>
      <NostrAccount compact />
      <LanguageButton size="small" />
      <ModeButton size="small" />
      <Box
        component="button"
        type="button"
        aria-label={t('shell.profile.aria')}
        onClick={() => navigate('/tigefa')}
        sx={{ ml: 0.7, p: 0, border: 0, bgcolor: 'transparent', borderRadius: '50%', cursor: 'pointer', display: 'inline-flex' }}
      >
        <InitialAvatar name={profileName} size={31} src={profilePicture} />
      </Box>
    </Box>
  );
}

function MobileBottomNav({
  routeName,
  onCompose,
}: {
  routeName: RouteName;
  onCompose: () => void;
}) {
  const { navigate } = useRouter();
  const { t } = useLocalization();
  const theme = useTheme();

  const items: Array<{ to: string; label: string; route: RouteName; icon: ReactNode }> = [
    { to: '/', label: t('shell.nav.home'), route: 'home', icon: routeName === 'home' ? <HomeRoundedIcon /> : <HomeOutlinedIcon /> },
    { to: '/jelajah', label: t('shell.nav.explore'), route: 'explore', icon: routeName === 'explore' ? <TravelExploreRoundedIcon /> : <TravelExploreOutlinedIcon /> },
    { to: '/disimpan', label: t('shell.nav.saved'), route: 'saved', icon: routeName === 'saved' ? <BookmarkRoundedIcon /> : <BookmarkBorderRoundedIcon /> },
    { to: '/tigefa', label: t('shell.nav.profile'), route: 'profile', icon: routeName === 'profile' ? <PersonRoundedIcon /> : <PersonOutlineRoundedIcon /> },
  ];

  const itemSx = (active: boolean) => ({
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0.25,
    height: 58,
    border: 0,
    bgcolor: 'transparent',
    cursor: 'pointer',
    fontFamily: 'inherit',
    color: active ? 'primary.main' : 'text.secondary',
    '& svg': { fontSize: 23 },
    '& span': { fontSize: '0.65rem', fontWeight: active ? 700 : 600, lineHeight: 1 },
  }) as const;

  return (
    <Box
      component="nav"
      aria-label={t('shell.nav.bottomAria')}
      sx={{
        display: { xs: 'flex', md: 'none' },
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 30,
        height: 'calc(60px + env(safe-area-inset-bottom))',
        pb: 'env(safe-area-inset-bottom)',
        bgcolor: alpha(theme.palette.background.paper, 0.94),
        backdropFilter: 'blur(18px)',
        borderTop: '1px solid',
        borderColor: 'divider',
      }}
    >
      {items.slice(0, 2).map((item) => (
        <Box component="button" type="button" key={item.to} aria-label={item.label} aria-current={routeName === item.route ? 'page' : undefined} onClick={() => navigate(item.to)} sx={itemSx(routeName === item.route)}>
          {item.icon}
          <span>{item.label}</span>
        </Box>
      ))}

      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Box
          component="button"
          type="button"
          aria-label={t('shell.compose.aria')}
          onClick={onCompose}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.55,
            height: 42,
            px: 1.75,
            border: 0,
            borderRadius: 99,
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            fontWeight: 700,
            fontSize: '0.78rem',
            fontFamily: 'inherit',
            cursor: 'pointer',
            boxShadow: `0 6px 18px ${alpha(theme.palette.primary.main, 0.28)}`,
            '& svg': { fontSize: 19 },
          }}
        >
          <EditRoundedIcon />
          {t('shell.compose.short')}
        </Box>
      </Box>

      {items.slice(2).map((item) => (
        <Box component="button" type="button" key={item.to} aria-label={item.label} aria-current={routeName === item.route ? 'page' : undefined} onClick={() => navigate(item.to)} sx={itemSx(routeName === item.route)}>
          {item.icon}
          <span>{item.label}</span>
        </Box>
      ))}
    </Box>
  );
}

function RightRail({
  meta,
  route,
  onToast,
}: {
  meta: MetaResponse;
  route: ParsedRoute;
  onToast: (message: string) => void;
}) {
  const theme = useTheme();
  const { navigate } = useRouter();
  const { locale, t } = useLocalization();
  const [term, setTerm] = useState(route.q || (route.tag ? `#${route.tag}` : ''));

  useEffect(() => {
    setTerm(route.q || (route.tag ? `#${route.tag}` : ''));
  }, [route.q, route.tag]);

  const cardSx = {
    p: 2.2,
    borderRadius: 3.5,
    border: '1px solid',
    borderColor: 'divider',
    bgcolor: 'background.paper',
  } as const;

  return (
    <Box
      component="aside"
      aria-label={t('shell.aside.aria')}
      sx={{
        display: { xs: 'none', lg: 'block' },
        width: 332,
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        height: '100vh',
        overflowY: 'auto',
        py: 2.4,
        pl: 2.8,
        pr: 0.5,
      }}
    >
      <Box
        component="form"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          const text = term.trim().replace(/^#/, '');
          if (!text) navigate('/jelajah');
          else if (term.trim().startsWith('#')) navigate(`/jelajah?tag=${encodeURIComponent(text.toLowerCase())}`);
          else navigate(`/jelajah?q=${encodeURIComponent(text)}`);
        }}
        sx={{ mb: 2.2 }}
      >
        <TextField
          fullWidth
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder={t('shell.search.placeholder')}
          inputProps={{ 'aria-label': t('shell.search.aria'), maxLength: 100 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon sx={{ color: 'text.secondary', fontSize: 20 }} />
              </InputAdornment>
            ),
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              borderRadius: 99,
              pl: 1,
              bgcolor: alpha(theme.palette.text.primary, theme.palette.mode === 'light' ? 0.035 : 0.05),
              '& fieldset': { borderColor: 'transparent' },
              '&.Mui-focused': { bgcolor: 'background.paper' },
              '&.Mui-focused fieldset': { borderColor: 'primary.main' },
            },
          }}
        />
      </Box>

      <Paper sx={{ ...cardSx, mb: 2.2 }}>
        <Typography sx={{ fontWeight: 750, fontSize: '0.93rem', mb: 0.3 }}>{t('shell.nostr.title')}</Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem', lineHeight: 1.55, mb: 1.3 }}>
          {t('shell.nostr.description')}
        </Typography>
        <NostrAccount />
      </Paper>

      <Paper sx={{ ...cardSx, mb: 2.2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.3, mb: 1.4 }}>
          <InitialAvatar name={meta.profile.name} size={44} src={meta.profile.picture} />
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 750, fontSize: '0.95rem', lineHeight: 1.3 }}>
              {meta.profile.name}
            </Typography>
            <Typography noWrap sx={{ color: 'text.secondary', fontSize: '0.8rem', lineHeight: 1.3 }}>
              @{meta.profile.handle}
            </Typography>
          </Box>
        </Box>
        <Typography sx={{ color: 'text.secondary', fontSize: '0.84rem', lineHeight: 1.65 }}>
          {meta.profile.bio}
        </Typography>
        {meta.profile.focus.trim() ? (
          <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem', lineHeight: 1.5, mt: 0.8 }}>
            <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{t('shell.profile.focus')}</Box>{' '}
            {meta.profile.focus}
          </Typography>
        ) : null}
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.6, mt: 1.5, mb: 1.6 }}>
          <Typography sx={{ fontSize: '0.82rem', color: 'text.secondary' }}>
            <Box component="span" sx={{ fontWeight: 750, color: 'text.primary' }}>{compactNumber(meta.stats.notes, locale)}</Box>{' '}
            {t(meta.stats.notes === 1 ? 'shell.stats.notesUnit.one' : 'shell.stats.notesUnit.other')}
          </Typography>
          <Typography sx={{ fontSize: '0.82rem', color: 'text.secondary' }}>
            <Box component="span" sx={{ fontWeight: 750, color: 'text.primary' }}>{compactNumber(meta.stats.likes, locale)}</Box>{' '}
            {t(meta.stats.likes === 1 ? 'shell.stats.likesUnit.one' : 'shell.stats.likesUnit.other')}
          </Typography>
        </Box>
        <Button
          fullWidth
          variant="outlined"
          size="small"
          endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 16 }} />}
          onClick={() => navigate('/tigefa')}
          sx={{ justifyContent: 'space-between', py: 0.9, fontSize: '0.82rem' }}
        >
          {t('shell.profile.view')}
        </Button>
      </Paper>

      {meta.trending.length > 0 && (
        <Paper sx={{ ...cardSx, mb: 2.2, pb: 1.2 }}>
          <Typography sx={{ fontWeight: 750, fontSize: '0.93rem', mb: 1.2 }}>{t('shell.trending.title')}</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column' }}>
            {meta.trending.map((item, index) => (
              <Box
                component="button"
                type="button"
                key={item.tag}
                onClick={() => navigate(`/jelajah?tag=${encodeURIComponent(item.tag)}`)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.1,
                  width: '100%',
                  px: 1,
                  py: 1,
                  mx: -1,
                  border: 0,
                  borderRadius: 2.2,
                  bgcolor: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <Typography component="span" sx={{ color: 'text.secondary', fontSize: '0.76rem', width: 14, fontVariantNumeric: 'tabular-nums' }}>
                  {index + 1}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 650, fontSize: '0.87rem', color: 'primary.main', lineHeight: 1.35 }}>
                    #{item.tag}
                  </Typography>
                  <Typography sx={{ color: 'text.secondary', fontSize: '0.74rem', lineHeight: 1.35 }}>
                    {t(item.count === 1 ? 'shell.stats.notes.one' : 'shell.stats.notes.other', {
                      count: compactNumber(item.count, locale),
                    })}
                  </Typography>
                </Box>
                <TagRoundedIcon sx={{ fontSize: 16, color: 'text.secondary', opacity: 0.55 }} />
              </Box>
            ))}
          </Box>
        </Paper>
      )}

      <Paper
        sx={{
          ...cardSx,
          background:
            theme.palette.mode === 'light'
              ? 'linear-gradient(150deg, #FFFFFF 0%, #EAF1FF 100%)'
              : 'linear-gradient(150deg, #111C2D 0%, #0F1E37 100%)',
          borderColor: theme.palette.mode === 'light' ? '#C9D8F4' : '#294476',
        }}
      >
        <Typography sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 21, lineHeight: 1.25, letterSpacing: '-0.02em', mb: 0.8 }}>
          {t('shell.archive.title')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: '0.82rem', lineHeight: 1.6, mb: 1.5 }}>
          {t('shell.archive.description')}
        </Typography>
        <Box sx={{ display: 'flex', gap: 0.9 }}>
          <Button
            component="a"
            href={meta.archive.exportUrl}
            download="notes.zip"
            variant="contained"
            size="small"
            startIcon={<CloudDownloadRoundedIcon sx={{ fontSize: 17 }} />}
            onClick={() => onToast(t('shell.archive.toast'))}
            sx={{ flex: 1, fontSize: '0.78rem', px: 1.3 }}
          >
            {t('shell.archive.export')}
          </Button>
          <Button variant="outlined" size="small" onClick={() => navigate('/arsip')} sx={{ fontSize: '0.78rem', px: 1.4 }}>
            {t('shell.archive.guide')}
          </Button>
        </Box>
      </Paper>

      <Typography sx={{ color: 'text.secondary', fontSize: '0.69rem', lineHeight: 1.6, px: 0.5, mt: 2, mb: 1.5 }}>
        catatan · tigefa.top
      </Typography>
    </Box>
  );
}

function LoadingScreen() {
  const { t } = useLocalization();
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1.6 }}>
      <Brand />
      <Typography sx={{ color: 'text.secondary', fontSize: '0.82rem' }}>{t('shell.loading')}</Typography>
    </Box>
  );
}

function NotFoundView() {
  const { navigate } = useRouter();
  const { t } = useLocalization();
  useEffect(() => {
    document.title = t('shell.notFound.documentTitle');
  }, [t]);
  return (
    <>
      <PageHeader title={t('shell.notFound.title')} />
      <Box sx={{ px: 3, py: 8, textAlign: 'center' }}>
        <Typography sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 27, letterSpacing: '-0.02em', mb: 0.8 }}>
          {t('shell.notFound.heading')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', mb: 2.4 }}>
          {t('shell.notFound.description')}
        </Typography>
        <Button variant="contained" onClick={() => navigate('/')}>{t('shell.notFound.back')}</Button>
      </Box>
    </>
  );
}

function AppShell() {
  const { path, navigate } = useRouter();
  const { t } = useLocalization();
  const route = useMemo(() => parseRoute(path), [path]);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [metaError, setMetaError] = useState('');
  const [metaLoading, setMetaLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [lightbox, setLightbox] = useState<{ images: NoteImage[]; index: number }>({ images: [], index: 0 });
  const [composeSignal, setComposeSignal] = useState(0);

  const onToast = useCallback((message: string) => setToast(message), []);

  const withGlobalProfile = useCallback(async (next: MetaResponse): Promise<MetaResponse> => {
    const patch = await fetchGlobalProfile(next.profile.pubkey).catch(() => null);
    return patch ? { ...next, profile: { ...next.profile, ...patch } } : next;
  }, []);

  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    setMetaError('');
    try {
      const next = await fetchMeta();
      setMeta(await withGlobalProfile(next));
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : '');
    } finally {
      setMetaLoading(false);
    }
  }, [withGlobalProfile]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  // Segarkan statistik tanpa menampilkan layar muat.
  const refreshMeta = useCallback(() => {
    fetchMeta()
      .then((next) => withGlobalProfile(next))
      .then(setMeta)
      .catch(() => {
        // Statistik yang sedikit tertunda tidak boleh mengganggu linimasa.
      });
  }, [withGlobalProfile]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [path]);

  const openComposer = useCallback(() => {
    if (route.name !== 'home') navigate('/');
    setComposeSignal((value) => value + 1);
  }, [navigate, route.name]);

  const openImages = useCallback((images: NoteImage[], index: number) => {
    setLightbox({ images, index });
  }, []);

  if (metaLoading && !meta) return <LoadingScreen />;

  if (metaError || !meta) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', px: 3, textAlign: 'center' }}>
        <Brand />
        <Typography component="h1" sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 28, mt: 2.5, mb: 0.8 }}>
          {t('shell.error.title')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', maxWidth: 380, mb: 2.5 }}>
          {metaError || t('shell.error.server')}
        </Typography>
        <Button variant="contained" onClick={() => { void loadMeta(); }}>{t('shell.error.retry')}</Button>
      </Box>
    );
  }

  let content: ReactNode;
  switch (route.name) {
    case 'home':
      content = (
        <HomeView
          meta={meta}
          onMetaRefresh={refreshMeta}
          onToast={onToast}
          onOpenImages={openImages}
          composeSignal={composeSignal}
        />
      );
      break;
    case 'explore':
      content = (
        <ExploreView
          meta={meta}
          onMetaRefresh={refreshMeta}
          onToast={onToast}
          onOpenImages={openImages}
          q={route.q}
          tag={route.tag}
        />
      );
      break;
    case 'saved':
      content = <SavedView onMetaRefresh={refreshMeta} onToast={onToast} onOpenImages={openImages} />;
      break;
    case 'note':
      content = (
        <NoteDetailView
          id={route.noteId ?? ''}
          meta={meta}
          onMetaRefresh={refreshMeta}
          onToast={onToast}
          onOpenImages={openImages}
        />
      );
      break;
    case 'profile':
      content = <ProfileView meta={meta} onMetaRefresh={refreshMeta} onToast={onToast} onOpenImages={openImages} />;
      break;
    case 'archive':
      content = <ArchiveView meta={meta} onToast={onToast} />;
      break;
    case 'dashboard':
      content = <DashboardView onToast={onToast} />;
      break;
    default:
      content = <NotFoundView />;
  }

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'center', maxWidth: route.name === 'dashboard' ? 1600 : 1320, mx: 'auto', minHeight: '100vh', px: { xs: 0, sm: 1.5, lg: 2.5 } }}>
        <LeftRail meta={meta} routeName={route.name} onCompose={openComposer} />

        <Box
          component="main"
          sx={{
            width: route.name === 'dashboard' ? { xs: '100%', md: 'auto' } : { xs: '100%', md: 620, lg: 640 },
            flex: route.name === 'dashboard' ? { xs: '1 1 100%', md: '1 1 auto' } : '0 0 auto',
            minWidth: 0,
            minHeight: '100vh',
            bgcolor: route.name === 'dashboard' ? 'background.default' : 'background.paper',
            borderLeft: { md: '1px solid' },
            borderRight: { md: '1px solid' },
            borderColor: 'divider',
            pb: { xs: 'calc(72px + env(safe-area-inset-bottom))', md: 0 },
          }}
        >
          <MobileTopBar profileName={meta.profile.name} profilePicture={meta.profile.picture} routeName={route.name} />
          {content}
        </Box>

        {route.name !== 'dashboard' && <RightRail meta={meta} route={route} onToast={onToast} />}
      </Box>

      <MobileBottomNav routeName={route.name} onCompose={openComposer} />

      <Lightbox
        images={lightbox.images}
        index={lightbox.index}
        onChange={(index) => setLightbox((current) => ({ ...current, index }))}
        onClose={() => setLightbox({ images: [], index: 0 })}
      />

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={2800}
        onClose={() => setToast('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: '78px !important', md: '24px !important' } }}
      >
        <Alert
          onClose={() => setToast('')}
          severity="info"
          variant="filled"
          icon={false}
          sx={{
            borderRadius: 99,
            px: 2.2,
            py: 0.45,
            fontSize: '0.83rem',
            fontWeight: 600,
            bgcolor: 'text.primary',
            color: 'background.paper',
            boxShadow: '0 10px 30px rgba(0,0,0,.18)',
          }}
        >
          {toast}
        </Alert>
      </Snackbar>
    </>
  );
}

export default function App() {
  return (
    <LocalizationProvider>
      <AppRoot />
    </LocalizationProvider>
  );
}

function AppRoot() {
  const { language } = useLocalization();
  const [pref, setPref] = useState<ModePref>(readModePref);
  const [systemDark, setSystemDark] = useState(() => {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const resolved: 'light' | 'dark' = pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
  const theme = useMemo(() => createAppTheme(resolved, language), [resolved, language]);

  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    try {
      localStorage.setItem(MODE_KEY, pref);
    } catch {
      // Abaikan jika penyimpanan diblokir.
    }
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', resolved === 'light' ? '#1E4ED8' : '#101823');
  }, [pref, resolved]);

  const modeValue = useMemo<ModeValue>(
    () => ({
      pref,
      resolved,
      cycle: () => setPref((current) => (current === 'system' ? 'light' : current === 'light' ? 'dark' : 'system')),
    }),
    [pref, resolved],
  );

  return (
    <ModeContext.Provider value={modeValue}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <RouterProvider>
          <NostrProvider>
            <AppShell />
          </NostrProvider>
        </RouterProvider>
      </ThemeProvider>
    </ModeContext.Provider>
  );
}
