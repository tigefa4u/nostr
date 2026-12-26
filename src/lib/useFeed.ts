import { useCallback, useEffect, useRef, useState } from 'react';
import type { Note } from '../shared/types';
import { fetchFeed, toggleNote, type FeedQuery } from './api';
import { useNostr } from './nostrClient';

interface Options {
  onToast: (message: string) => void;
  onMetaStale?: () => void;
  enabled?: boolean;
}

function applyToggle(note: Note, action: 'like' | 'bookmark', active: boolean, count: number): Note {
  return action === 'like'
    ? { ...note, liked: active, likeCount: count }
    : { ...note, bookmarked: active, bookmarkCount: count };
}

/**
 * Status linimasa: memuat halaman pertama, memuat tambahan, dan pembaruan
 * optimistis untuk suka/simpanan dengan rollback saat permintaan gagal.
 */
export function useFeed(query: FeedQuery, options: Options) {
  const { onToast, onMetaStale, enabled = true } = options;
  // Muat ulang feed saat identitas Nostr berubah (suka & simpanan ikut pubkey).
  const { identity } = useNostr();
  const identityKey = identity?.pubkey ?? '';
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const queryKey = JSON.stringify(query);
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchFeed({ ...JSON.parse(queryKey) as FeedQuery, offset: 0 }, controller.signal)
      .then((data) => {
        setNotes(data.notes);
        setNextOffset(data.nextOffset);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Linimasa gagal dimuat.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryKey, reloadCount, enabled, identityKey]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  const loadMore = useCallback(async () => {
    if (nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await fetchFeed({ ...queryRef.current, offset: nextOffset });
      setNotes((current) => {
        const seen = new Set(current.map((note) => note.id));
        return [...current, ...data.notes.filter((note) => !seen.has(note.id))];
      });
      setNextOffset(data.nextOffset);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat catatan berikutnya.');
    } finally {
      setLoadingMore(false);
    }
  }, [nextOffset, loadingMore, onToast]);

  const toggle = useCallback(
    async (note: Note, action: 'like' | 'bookmark'): Promise<boolean | null> => {
      const previous = note;
      const optimisticActive = action === 'like' ? !note.liked : !note.bookmarked;
      const optimisticCount = Math.max(
        0,
        (action === 'like' ? note.likeCount : note.bookmarkCount) + (optimisticActive ? 1 : -1),
      );
      setNotes((current) =>
        current.map((item) => (item.id === note.id ? applyToggle(item, action, optimisticActive, optimisticCount) : item)),
      );
      try {
        const result = await toggleNote(note.id, action);
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? applyToggle(item, action, result.active, result.count) : item)),
        );
        onMetaStale?.();
        return result.active;
      } catch (err) {
        setNotes((current) => current.map((item) => (item.id === note.id ? previous : item)));
        onToast(err instanceof Error ? err.message : 'Aksi gagal. Coba lagi.');
        return null;
      }
    },
    [onToast, onMetaStale],
  );

  const prepend = useCallback((note: Note) => {
    setNotes((current) => [note, ...current.filter((item) => item.id !== note.id)]);
  }, []);

  const update = useCallback((updater: (note: Note) => Note) => {
    setNotes((current) => current.map(updater));
  }, []);

  const remove = useCallback((id: string) => {
    setNotes((current) => current.filter((note) => note.id !== id));
  }, []);

  return { notes, loading, loadingMore, error, nextOffset, reload, loadMore, toggle, prepend, update, remove };
}
