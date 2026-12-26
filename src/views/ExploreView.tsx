import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Tab,
  Tabs,
  TextField,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import TravelExploreRoundedIcon from '@mui/icons-material/TravelExploreRounded';
import type { MetaResponse, NoteImage } from '../shared/types';
import { NoteCard } from '../components/NoteCard';
import { EmptyState, ErrorState, FeedSkeleton, PageHeader } from '../components/FeedStates';
import { useFeed } from '../lib/useFeed';
import { useRouter } from '../lib/router';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  meta: MetaResponse;
  onMetaRefresh: () => void;
  onToast: (message: string) => void;
  onOpenImages: (images: NoteImage[], index: number) => void;
  q: string;
  tag: string;
}

type ExploreTab = 'top' | 'latest' | 'media' | 'replies';

export function ExploreView({ meta, onMetaRefresh, onToast, onOpenImages, q, tag }: Props) {
  const { navigate } = useRouter();
  const theme = useTheme();
  const { t } = useLocalization();
  const [term, setTerm] = useState(q || (tag ? `#${tag}` : ''));
  const [tab, setTab] = useState<ExploreTab>('top');

  useEffect(() => {
    setTerm(q || (tag ? `#${tag}` : ''));
  }, [q, tag]);

  useEffect(() => {
    document.title = q
      ? t('pages.explore.documentTitle.query', { q })
      : tag
        ? t('pages.explore.documentTitle.tag', { tag })
        : t('pages.explore.documentTitle');
  }, [q, tag, t]);

  const query = useMemo(() => {
    const base = {
      ...(q ? { q } : {}),
      ...(tag ? { tag } : {}),
      limit: 20,
    };
    if (tab === 'top') return { ...base, sort: 'popular' as const };
    if (tab === 'latest') return { ...base, sort: 'latest' as const };
    if (tab === 'media') return { ...base, sort: 'latest' as const, view: 'media' as const };
    return { ...base, sort: 'latest' as const, view: 'replies' as const };
  }, [q, tag, tab]);
  const feed = useFeed(query, { onToast, onMetaStale: onMetaRefresh });

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = term.trim().replace(/^#/, '');
    if (!cleaned) {
      navigate('/jelajah');
      return;
    }
    // Tagar yang diketik langsung menjadi filter tagar.
    if (term.trim().startsWith('#')) navigate(`/jelajah?tag=${encodeURIComponent(cleaned.toLowerCase())}`);
    else navigate(`/jelajah?q=${encodeURIComponent(cleaned)}`);
  };

  const clearFilter = () => {
    setTerm('');
    navigate('/jelajah');
  };

  const title = tag ? `#${tag}` : q ? `“${q}”` : t('pages.explore.title');
  const subtitle = tag
    ? t('pages.explore.subtitle.tag')
    : q
      ? t('pages.explore.subtitle.search')
      : t('pages.explore.subtitle.default');

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        right={
          (q || tag) ? (
            <Button size="small" color="inherit" startIcon={<CloseRoundedIcon />} onClick={clearFilter} sx={{ color: 'text.secondary', px: 1.2 }}>
              {t('pages.explore.clear')}
            </Button>
          ) : undefined
        }
        bottom={
          <Tabs
            value={tab}
            onChange={(_, value: ExploreTab) => setTab(value)}
            variant="scrollable"
            allowScrollButtonsMobile
            aria-label={t('pages.explore.tabsAria')}
          >
            <Tab value="top" label={t('pages.explore.tab.top')} />
            <Tab value="latest" label={t('pages.explore.tab.latest')} />
            <Tab value="media" label={t('pages.explore.tab.media')} />
            <Tab value="replies" label={t('pages.explore.tab.replies')} />
          </Tabs>
        }
      />

      <Box
        component="form"
        onSubmit={submitSearch}
        sx={{ px: { xs: 2, sm: 2.5 }, py: 1.6, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}
      >
        <TextField
          fullWidth
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder={t('pages.explore.search.placeholder')}
          inputProps={{ 'aria-label': t('pages.explore.search.aria'), maxLength: 100 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon sx={{ color: 'text.secondary', fontSize: 21 }} />
              </InputAdornment>
            ),
            endAdornment: term ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  aria-label={t('pages.explore.search.clear')}
                  onClick={() => setTerm('')}
                >
                  <CloseRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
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

      {!q && !tag && meta.trending.length > 0 && (
        <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 1.8, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography sx={{ fontSize: '0.74rem', fontWeight: 700, color: 'text.secondary', mb: 1 }}>
            {t('pages.explore.trending')}
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.8 }}>
            {meta.trending.map((item) => (
              <Chip
                key={item.tag}
                label={`#${item.tag} · ${item.count}`}
                clickable
                onClick={() => navigate(`/jelajah?tag=${encodeURIComponent(item.tag)}`)}
                sx={{
                  bgcolor: alpha(theme.palette.primary.main, 0.08),
                  color: 'primary.main',
                  fontSize: '0.8rem',
                  '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.15) },
                }}
              />
            ))}
          </Box>
        </Box>
      )}

      {feed.loading ? (
        <FeedSkeleton count={3} />
      ) : feed.error ? (
        <ErrorState message={feed.error} onRetry={feed.reload} />
      ) : feed.notes.length === 0 ? (
        <EmptyState
          icon={<TravelExploreRoundedIcon />}
          title={t('pages.explore.empty.title')}
          description={
            q || tag
              ? t('pages.explore.empty.filtered')
              : t('pages.explore.empty.default')
          }
          action={
            q || tag ? (
              <Button variant="outlined" onClick={clearFilter}>
                {t('pages.explore.empty.clear')}
              </Button>
            ) : (
              <Button variant="outlined" onClick={() => navigate('/')}>
                {t('pages.explore.empty.home')}
              </Button>
            )
          }
        />
      ) : (
        <Box component="section" aria-label={t('pages.explore.resultsAria')}>
          {feed.notes.map((note) => (
            <Box key={note.id} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
              <NoteCard note={note} onToggle={feed.toggle} onImage={onOpenImages} onToast={onToast} />
            </Box>
          ))}
          <Box sx={{ px: 2.5, py: 2.5, textAlign: 'center' }}>
            {feed.nextOffset !== null ? (
              <Button variant="outlined" onClick={() => { void feed.loadMore(); }} disabled={feed.loadingMore}>
                {feed.loadingMore ? t('pages.common.loadingMore') : t('pages.common.loadMore')}
              </Button>
            ) : (
              <Typography sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontStyle: 'italic', color: 'text.secondary', fontSize: '0.95rem' }}>
                {t('pages.explore.end')}
              </Typography>
            )}
          </Box>
        </Box>
      )}
    </>
  );
}
