import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Tab, Tabs, Typography } from '@mui/material';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import CenterFocusStrongRoundedIcon from '@mui/icons-material/CenterFocusStrongRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import type { MetaResponse, NoteImage } from '../shared/types';
import { Composer } from '../components/Composer';
import { NoteCard } from '../components/NoteCard';
import { EmptyState, ErrorState, FeedSkeleton, PageHeader } from '../components/FeedStates';
import { useFeed } from '../lib/useFeed';
import { compactNumber } from '../lib/format';
import { parseFocusTopics } from '../lib/focus';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  meta: MetaResponse;
  onMetaRefresh: () => void;
  onToast: (message: string) => void;
  onOpenImages: (images: NoteImage[], index: number) => void;
  composeSignal: number;
}

type SortMode = 'latest' | 'popular' | 'focus';

export function HomeView({ meta, onMetaRefresh, onToast, onOpenImages, composeSignal }: Props) {
  const { t, locale } = useLocalization();
  const [sort, setSort] = useState<SortMode>('latest');
  const focusTopics = useMemo(() => parseFocusTopics(meta.profile.focus), [meta.profile.focus]);
  const query = useMemo(
    () =>
      sort === 'focus'
        ? { sort: 'latest' as const, focus: meta.profile.focus, limit: 20 }
        : { sort, limit: 20 },
    [sort, meta.profile.focus],
  );
  const feed = useFeed(query, { onToast, onMetaStale: onMetaRefresh });
  const [localSignal, setLocalSignal] = useState(0);
  const effectiveSignal = composeSignal + localSignal;

  useEffect(() => {
    document.title = t('meta.title');
  }, [t]);

  const statsSubtitle = `${t(
    meta.stats.notes === 1 ? 'notes.home.statsNotes.one' : 'notes.home.statsNotes.other',
    { count: compactNumber(meta.stats.notes, locale) },
  )} · ${t(
    meta.stats.likes === 1 ? 'notes.home.statsLikes.one' : 'notes.home.statsLikes.other',
    { count: compactNumber(meta.stats.likes, locale) },
  )}`;
  const subtitle =
    sort === 'focus'
      ? focusTopics.length > 0
        ? t('notes.home.focusSubtitle', { topics: focusTopics.join(', ') })
        : t('notes.home.focusUnset')
      : statsSubtitle;

  return (
    <>
      <PageHeader
        title={t('shell.nav.home')}
        subtitle={subtitle}
        bottom={
          <Tabs
            value={sort}
            onChange={(_, value: SortMode) => setSort(value)}
            variant="fullWidth"
            aria-label={t('notes.home.tabsAria')}
          >
            <Tab value="latest" label={t('notes.home.latest')} />
            <Tab value="popular" label={t('notes.home.popular')} />
            <Tab value="focus" label={t('notes.home.focus')} />
          </Tabs>
        }
      />

      <Composer
        authorName={meta.profile.name}
        onToast={onToast}
        focusSignal={effectiveSignal}
        onDone={(note) => {
          if (sort === 'latest') feed.prepend(note);
          else feed.reload();
          onMetaRefresh();
          onToast(t('notes.home.published'));
        }}
      />

      {feed.loading ? (
        <FeedSkeleton count={4} />
      ) : feed.error ? (
        <ErrorState message={feed.error} onRetry={feed.reload} />
      ) : feed.notes.length === 0 ? (
        sort === 'focus' ? (
          <EmptyState
            icon={<CenterFocusStrongRoundedIcon />}
            title={t('notes.home.focusEmptyTitle')}
            description={
              focusTopics.length > 0
                ? t('notes.home.focusEmptyWithTopics', { topics: focusTopics.join(', ') })
                : t('notes.home.focusEmptyNoTopics')
            }
            action={
              <Button variant="outlined" onClick={() => setSort('latest')}>
                {t('notes.home.viewLatest')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<EditNoteRoundedIcon />}
            title={t('notes.home.emptyTitle')}
            description={t('notes.home.emptyDescription')}
            action={
              <Button variant="contained" startIcon={<AutoAwesomeRoundedIcon />} onClick={() => setLocalSignal((value) => value + 1)}>
                {t('notes.home.emptyAction')}
              </Button>
            }
          />
        )
      ) : (
        <>
          <Box component="section" aria-label={t('notes.home.timelineAria')}>
            {feed.notes.map((note) => (
              <Box key={note.id} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
                <NoteCard note={note} onToggle={feed.toggle} onImage={onOpenImages} onToast={onToast} />
              </Box>
            ))}
          </Box>

          <Box sx={{ px: 2.5, py: 2.5, textAlign: 'center' }}>
            {feed.nextOffset !== null ? (
              <Button variant="outlined" onClick={() => { void feed.loadMore(); }} disabled={feed.loadingMore}>
                {feed.loadingMore ? t('notes.home.loadingMore') : t('notes.home.loadMore')}
              </Button>
            ) : (
              <Typography sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontStyle: 'italic', color: 'text.secondary', fontSize: '0.95rem' }}>
                {t('notes.home.end')}
              </Typography>
            )}
          </Box>

          {sort === 'popular' && (
            <Alert severity="info" sx={{ mx: 2.5, mb: 2.5, borderRadius: 2.5, fontSize: '0.8rem' }}>
              {t('notes.home.popularNote')}
            </Alert>
          )}
        </>
      )}
    </>
  );
}
