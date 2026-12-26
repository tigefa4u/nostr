import { useEffect, useMemo } from 'react';
import { Box, Button } from '@mui/material';
import BookmarkBorderRoundedIcon from '@mui/icons-material/BookmarkBorderRounded';
import type { NoteImage } from '../shared/types';
import { NoteCard } from '../components/NoteCard';
import { EmptyState, ErrorState, FeedSkeleton, PageHeader } from '../components/FeedStates';
import { useFeed } from '../lib/useFeed';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  onMetaRefresh: () => void;
  onToast: (message: string) => void;
  onOpenImages: (images: NoteImage[], index: number) => void;
}

export function SavedView({ onMetaRefresh, onToast, onOpenImages }: Props) {
  const { t } = useLocalization();
  const query = useMemo(() => ({ view: 'saved' as const, sort: 'latest' as const, limit: 30 }), []);
  const feed = useFeed(query, { onToast, onMetaStale: onMetaRefresh });

  useEffect(() => {
    document.title = t('pages.saved.documentTitle');
  }, [t]);

  const toggle = async (note: Parameters<typeof feed.toggle>[0], action: 'like' | 'bookmark') => {
    const wasBookmarked = note.bookmarked;
    const result = await feed.toggle(note, action);
    if (action === 'bookmark' && wasBookmarked && result === false) {
      feed.remove(note.id);
    }
  };

  return (
    <>
      <PageHeader title={t('pages.saved.title')} subtitle={t('pages.saved.subtitle')} />
      {feed.loading ? (
        <FeedSkeleton count={3} />
      ) : feed.error ? (
        <ErrorState message={feed.error} onRetry={feed.reload} />
      ) : feed.notes.length === 0 ? (
        <EmptyState
          icon={<BookmarkBorderRoundedIcon />}
          title={t('pages.saved.empty.title')}
          description={t('pages.saved.empty.description')}
          action={
            <Button component="a" href="/" variant="outlined">
              {t('pages.saved.empty.action')}
            </Button>
          }
        />
      ) : (
        <Box component="section" aria-label={t('pages.saved.listAria')}>
          {feed.notes.map((note) => (
            <Box key={note.id} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
              <NoteCard note={note} onToggle={toggle} onImage={onOpenImages} onToast={onToast} />
            </Box>
          ))}
          <Box sx={{ px: 2.5, py: 2.5, textAlign: 'center' }}>
            <Button variant="text" color="inherit" onClick={() => { void feed.loadMore(); }} disabled={feed.loadingMore || feed.nextOffset === null} sx={{ color: 'text.secondary' }}>
              {feed.nextOffset === null
                ? t('pages.saved.end')
                : feed.loadingMore
                  ? t('pages.common.loadingMore')
                  : t('pages.common.loadMore')}
            </Button>
          </Box>
        </Box>
      )}
    </>
  );
}
