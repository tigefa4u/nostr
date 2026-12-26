import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Typography, alpha, useTheme } from '@mui/material';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import type { MetaResponse, Note, NoteImage, ThreadResponse } from '../shared/types';
import { fetchThread, toggleNote } from '../lib/api';
import { Composer } from '../components/Composer';
import { NoteCard } from '../components/NoteCard';
import { EmptyState, ErrorState, FeedSkeleton, PageHeader } from '../components/FeedStates';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  id: string;
  meta: MetaResponse;
  onMetaRefresh: () => void;
  onToast: (message: string) => void;
  onOpenImages: (images: NoteImage[], index: number) => void;
}

type ToggleAction = 'like' | 'bookmark';

function applyToggle(note: Note, action: ToggleAction, active: boolean, count: number): Note {
  return action === 'like'
    ? { ...note, liked: active, likeCount: count }
    : { ...note, bookmarked: active, bookmarkCount: count };
}

function mapThread(thread: ThreadResponse, id: string, updater: (note: Note) => Note): ThreadResponse {
  return {
    note: thread.note.id === id ? updater(thread.note) : thread.note,
    ancestors: thread.ancestors.map((note) => (note.id === id ? updater(note) : note)),
    replies: thread.replies.map((note) => (note.id === id ? updater(note) : note)),
  };
}

export function NoteDetailView({ id, meta, onMetaRefresh, onToast, onOpenImages }: Props) {
  const { t } = useLocalization();
  const theme = useTheme();
  const [thread, setThread] = useState<ThreadResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [focusSignal, setFocusSignal] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setThread(null);
    fetchThread(id, controller.signal)
      .then((data) => {
        setThread(data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : t('notes.detail.loadFailed'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, reloadCount]);

  useEffect(() => {
    if (thread) {
      document.title = t('notes.detail.documentTitle', { name: thread.note.author.name });
    }
  }, [thread, t]);

  const updateNote = useCallback((noteId: string, updater: (note: Note) => Note) => {
    setThread((current) => (current ? mapThread(current, noteId, updater) : current));
  }, []);

  const handleToggle = async (note: Note, action: ToggleAction) => {
    const snapshot = thread;
    const optimisticActive = action === 'like' ? !note.liked : !note.bookmarked;
    const optimisticCount = Math.max(
      0,
      (action === 'like' ? note.likeCount : note.bookmarkCount) + (optimisticActive ? 1 : -1),
    );
    updateNote(note.id, (item) => applyToggle(item, action, optimisticActive, optimisticCount));
    try {
      const result = await toggleNote(note.id, action);
      updateNote(note.id, (item) => applyToggle(item, action, result.active, result.count));
      onMetaRefresh();
    } catch (err) {
      if (snapshot) setThread(snapshot);
      onToast(err instanceof Error ? err.message : t('notes.detail.actionFailed'));
    }
  };

  return (
    <>
      <PageHeader
        back
        title={t('notes.detail.title')}
        subtitle={thread ? t('notes.detail.byline', { handle: thread.note.author.handle }) : undefined}
      />

      {loading ? (
        <FeedSkeleton count={2} />
      ) : error || !thread ? (
        <ErrorState message={error || t('notes.detail.notFound')} onRetry={() => setReloadCount((value) => value + 1)} />
      ) : (
        <>
          {thread.ancestors.length > 0 && (
            <Box component="section" aria-label={t('notes.detail.ancestorsAria')} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
              {thread.ancestors.map((note, index) => (
                <Box key={note.id} sx={{ position: 'relative' }}>
                  <NoteCard
                    note={note}
                    variant="ancestor"
                    onToggle={handleToggle}
                    onImage={onOpenImages}
                    onToast={onToast}
                  />
                  {index < thread.ancestors.length - 1 && (
                    <Box
                      aria-hidden="true"
                      sx={{
                        position: 'absolute',
                        left: 39.5,
                        bottom: -13,
                        width: 1.5,
                        height: 26,
                        bgcolor: alpha(theme.palette.primary.main, 0.25),
                        zIndex: 2,
                      }}
                    />
                  )}
                </Box>
              ))}
            </Box>
          )}

          <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
            <NoteCard
              note={thread.note}
              variant="focus"
              onToggle={handleToggle}
              onImage={onOpenImages}
              onToast={onToast}
              onReply={() => setFocusSignal((value) => value + 1)}
            />
          </Box>

          <Composer
            parent={thread.note}
            authorName={meta.profile.name}
            onToast={onToast}
            focusSignal={focusSignal}
            onDone={(reply) => {
              setThread((current) =>
                current
                  ? {
                      ...current,
                      note: { ...current.note, replyCount: current.note.replyCount + 1 },
                      replies: [...current.replies, reply],
                    }
                  : current,
              );
              onMetaRefresh();
              onToast(t('notes.detail.replySent'));
            }}
          />

          <Box
            component="section"
            aria-label={t('notes.detail.repliesAria')}
            sx={{ px: { xs: 2, sm: 2.5 }, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', bgcolor: alpha(theme.palette.text.primary, 0.018) }}
          >
            <Typography sx={{ fontSize: '0.78rem', fontWeight: 700, color: 'text.secondary', letterSpacing: '0.01em' }}>
              {thread.replies.length > 0
                ? t(
                    thread.replies.length === 1
                      ? 'notes.detail.repliesCount.one'
                      : 'notes.detail.repliesCount.other',
                    { count: thread.replies.length },
                  )
                : t('notes.detail.repliesLabel')}
            </Typography>
          </Box>

          {thread.replies.length === 0 ? (
            <EmptyState
              icon={<ChatBubbleOutlineRoundedIcon />}
              title={t('notes.detail.emptyTitle')}
              description={t('notes.detail.emptyDescription')}
              action={
                <Button variant="outlined" onClick={() => setFocusSignal((value) => value + 1)}>
                  {t('notes.detail.writeReply')}
                </Button>
              }
            />
          ) : (
            <Box>
              {thread.replies.map((reply) => (
                <Box key={reply.id} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
                  <NoteCard
                    note={reply}
                    variant="reply"
                    onToggle={handleToggle}
                    onImage={onOpenImages}
                    onToast={onToast}
                    onReply={() => setFocusSignal((value) => value + 1)}
                  />
                </Box>
              ))}
              <Typography sx={{ textAlign: 'center', color: 'text.secondary', fontSize: '0.8rem', py: 2.5 }}>
                {t('notes.detail.threadEnd')}
              </Typography>
            </Box>
          )}
        </>
      )}
    </>
  );
}
