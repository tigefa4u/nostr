import { useEffect, useMemo, useState } from 'react';
import { Box, Button, IconButton, Link as MuiLink, Tab, Tabs, Tooltip, Typography, alpha, useTheme } from '@mui/material';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import CenterFocusStrongRoundedIcon from '@mui/icons-material/CenterFocusStrongRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import AlternateEmailRoundedIcon from '@mui/icons-material/AlternateEmailRounded';
import IosShareRoundedIcon from '@mui/icons-material/IosShareRounded';
import NotesRoundedIcon from '@mui/icons-material/NotesRounded';
import PhotoLibraryOutlinedIcon from '@mui/icons-material/PhotoLibraryOutlined';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import type { MetaResponse, NoteImage } from '../shared/types';
import { safeHttpUrl } from '../shared/profile';
import { InitialAvatar } from '../components/Avatar';
import { NoteCard } from '../components/NoteCard';
import { EmptyState, ErrorState, FeedSkeleton, PageHeader } from '../components/FeedStates';
import { compactNumber } from '../lib/format';
import { useFeed } from '../lib/useFeed';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  meta: MetaResponse;
  onMetaRefresh: () => void;
  onToast: (message: string) => void;
  onOpenImages: (images: NoteImage[], index: number) => void;
}

type ProfileTab = 'notes' | 'media' | 'replies';

export function ProfileView({ meta, onMetaRefresh, onToast, onOpenImages }: Props) {
  const theme = useTheme();
  const { t, locale } = useLocalization();
  const [tab, setTab] = useState<ProfileTab>('notes');

  useEffect(() => {
    document.title = t('pages.profile.documentTitle', {
      name: meta.profile.name,
      handle: meta.profile.handle,
    });
  }, [meta.profile, t]);

  const query = useMemo(() => {
    const authors = [meta.profile.pubkey];
    if (tab === 'media') return { view: 'media' as const, sort: 'latest' as const, authors, limit: 24 };
    if (tab === 'replies') return { view: 'replies' as const, sort: 'latest' as const, authors, limit: 24 };
    return { sort: 'latest' as const, authors, limit: 20 };
  }, [tab, meta.profile.pubkey]);
  const feed = useFeed(query, { onToast, onMetaStale: onMetaRefresh });

  const shareProfile = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/`);
      onToast(t('pages.profile.shareCopied'));
    } catch {
      onToast(t('pages.profile.shareBlocked'));
    }
  };

  const stats = [
    { label: t('pages.profile.stat.notes'), value: meta.stats.notes },
    { label: t('pages.profile.stat.replies'), value: meta.stats.replies },
    { label: t('pages.profile.stat.likes'), value: meta.stats.likes },
  ];
  const banner = safeHttpUrl(meta.profile.banner);
  const websiteUrl = safeHttpUrl(meta.profile.website) ?? 'https://tigefa.top';
  let websiteLabel = 'tigefa.top';
  try {
    websiteLabel = new URL(websiteUrl).hostname.replace(/^www\./, '') || websiteLabel;
  } catch {
    // Fallback ke label bawaan.
  }

  return (
    <>
      <PageHeader
        title={t('pages.profile.title')}
        subtitle={`@${meta.profile.handle}`}
        bottom={
          <Tabs
            value={tab}
            onChange={(_, value: ProfileTab) => setTab(value)}
            variant="fullWidth"
            aria-label={t('pages.profile.tabsAria')}
          >
            <Tab value="notes" label={t('pages.profile.tab.notes')} />
            <Tab value="media" label={t('pages.profile.tab.media')} />
            <Tab value="replies" label={t('pages.profile.tab.replies')} />
          </Tabs>
        }
      />

      <Box
        component="section"
        aria-label={t('pages.profile.identityAria')}
        sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Box
          sx={{
            position: 'relative',
            height: { xs: 132, sm: 158 },
            overflow: 'hidden',
            ...(banner
              ? { bgcolor: '#143C9E' }
              : { background: 'linear-gradient(118deg, #143C9E 0%, #1E4ED8 52%, #3F6FEC 100%)' }),
          }}
        >
          {banner ? (
            <>
              <Box
                component="img"
                src={banner}
                alt=""
                sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,.28) 100%)',
                }}
              />
            </>
          ) : (
            <>
              {/* Satu aksen besar: tanda kutip serif raksasa seperti halaman sampul buku catatan. */}
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  right: { xs: 8, sm: 26 },
                  top: { xs: -58, sm: -82 },
                  fontFamily: '"Newsreader Variable", Georgia, serif',
                  fontSize: { xs: 220, sm: 280 },
                  lineHeight: 1,
                  fontWeight: 500,
                  color: 'rgba(255,255,255,.11)',
                  userSelect: 'none',
                }}
              >
                ”
              </Box>
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 22,
                  height: 1,
                  bgcolor: 'rgba(255,255,255,.14)',
                }}
              />
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 46,
                  height: 1,
                  bgcolor: 'rgba(255,255,255,.09)',
                }}
              />
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  left: { xs: 22, sm: 32 },
                  bottom: 24,
                  width: 42,
                  height: 5,
                  borderRadius: 99,
                  bgcolor: 'secondary.main',
                }}
              />
            </>
          )}
        </Box>

        <Box sx={{ px: { xs: 2.25, sm: 3 }, pb: 2.4, position: 'relative' }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              mt: { xs: '-42px', sm: '-46px' },
              mb: 1.4,
              position: 'relative',
              zIndex: 1,
            }}
          >
            <Box
              sx={{
                p: '4px',
                borderRadius: '50%',
                bgcolor: 'background.paper',
                boxShadow: `0 0 0 1px ${theme.palette.divider}`,
                display: 'inline-flex',
              }}
            >
              <InitialAvatar name={meta.profile.name} size={82} src={meta.profile.picture} />
            </Box>
            <Tooltip title={t('pages.profile.share')}>
              <IconButton
                aria-label={t('pages.profile.share')}
                onClick={() => { void shareProfile(); }}
                sx={{
                  mb: 0.4,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.08), color: 'primary.main' },
                }}
              >
                <IosShareRoundedIcon sx={{ fontSize: 19 }} />
              </IconButton>
            </Tooltip>
          </Box>

          <Typography
            component="h2"
            sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 29, fontWeight: 560, letterSpacing: '-0.025em', lineHeight: 1.1, m: 0 }}
          >
            {meta.profile.name}
          </Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', mt: 0.2 }}>
            @{meta.profile.handle}
          </Typography>

          <Typography sx={{ mt: 1.35, fontSize: '0.94rem', lineHeight: 1.65, color: 'text.primary', maxWidth: 500 }}>
            {meta.profile.bio}
          </Typography>

          {meta.profile.focus.trim() ? (
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.75, mt: 1.1, color: 'text.secondary' }}>
              <CenterFocusStrongRoundedIcon sx={{ fontSize: 18, mt: 0.1 }} />
              <Typography sx={{ fontSize: '0.83rem', lineHeight: 1.5 }}>
                <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>{t('pages.profile.focus')}</Box>{' '}
                {meta.profile.focus}
              </Typography>
            </Box>
          ) : null}

          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mt: 1.4, color: 'text.secondary' }}>
            {meta.profile.location.trim() ? (
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.55 }}>
                <LocationOnOutlinedIcon sx={{ fontSize: 18 }} />
                <Typography sx={{ fontSize: '0.83rem' }}>{meta.profile.location}</Typography>
              </Box>
            ) : null}
            <MuiLink
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.55, color: 'primary.main', fontSize: '0.83rem', fontWeight: 600 }}
            >
              <LinkRoundedIcon sx={{ fontSize: 18 }} />
              {websiteLabel}
            </MuiLink>
            {meta.profile.nip05 ? (
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.55 }}>
                <AlternateEmailRoundedIcon sx={{ fontSize: 18 }} />
                <Typography sx={{ fontSize: '0.83rem' }}>{meta.profile.nip05}</Typography>
              </Box>
            ) : null}
          </Box>

          <Box sx={{ display: 'flex', gap: { xs: 2.6, sm: 3.4 }, mt: 2, pt: 1.8, borderTop: '1px solid', borderColor: 'divider' }}>
            {stats.map((item) => (
              <Box key={item.label} sx={{ display: 'flex', alignItems: 'baseline', gap: 0.6 }}>
                <Typography component="span" sx={{ fontWeight: 750, fontSize: '1rem', fontVariantNumeric: 'tabular-nums' }}>
                  {compactNumber(item.value, locale)}
                </Typography>
                <Typography component="span" sx={{ color: 'text.secondary', fontSize: '0.82rem' }}>
                  {item.label}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>

      {feed.loading ? (
        <FeedSkeleton count={3} />
      ) : feed.error ? (
        <ErrorState message={feed.error} onRetry={feed.reload} />
      ) : feed.notes.length === 0 ? (
        <EmptyState
          icon={tab === 'media' ? <PhotoLibraryOutlinedIcon /> : tab === 'replies' ? <ForumOutlinedIcon /> : <NotesRoundedIcon />}
          title={
            tab === 'media'
              ? t('pages.profile.empty.media.title')
              : tab === 'replies'
                ? t('pages.profile.empty.replies.title')
                : t('pages.profile.empty.notes.title')
          }
          description={
            tab === 'media'
              ? t('pages.profile.empty.media.description')
              : tab === 'replies'
                ? t('pages.profile.empty.replies.description')
                : t('pages.profile.empty.notes.description')
          }
          action={
            tab === 'notes' ? (
              <Button component="a" href="/" variant="outlined">
                {t('pages.profile.empty.action')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Box
          component="section"
          aria-label={t('pages.profile.sectionAria', {
            tab: t(
              tab === 'media'
                ? 'pages.profile.tab.media'
                : tab === 'replies'
                  ? 'pages.profile.tab.replies'
                  : 'pages.profile.tab.notes',
            ),
            name: meta.profile.name,
          })}
        >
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
                {t('pages.profile.end')}
              </Typography>
            )}
          </Box>
        </Box>
      )}
    </>
  );
}
