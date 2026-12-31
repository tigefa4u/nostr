import { useState, type MouseEvent, type ReactNode } from 'react';
import {
  Box,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import FavoriteBorderRoundedIcon from '@mui/icons-material/FavoriteBorderRounded';
import FavoriteRoundedIcon from '@mui/icons-material/FavoriteRounded';
import BookmarkBorderRoundedIcon from '@mui/icons-material/BookmarkBorderRounded';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import IosShareRoundedIcon from '@mui/icons-material/IosShareRounded';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import { Link, useRouter } from '../lib/router';
import { compactNumber, fullDate, relativeTime, timeZoneLabel } from '../lib/format';
import { isVideoMedia, type Note, type NoteImage } from '../shared/types';
import { InitialAvatar } from './Avatar';
import { NoteBody } from './NoteBody';
import { VideoPlayer } from './VideoPlayer';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  note: Note;
  onToggle?: (note: Note, action: 'like' | 'bookmark') => void;
  onImage?: (images: NoteImage[], index: number) => void;
  onToast?: (message: string) => void;
  onReply?: (note: Note) => void;
  variant?: 'feed' | 'focus' | 'reply' | 'ancestor';
}

const actionSx = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 0.5,
  color: 'text.secondary',
  fontSize: '0.8rem',
  fontWeight: 600,
  fontFamily: 'inherit',
  lineHeight: 1,
  minWidth: 0,
  px: 1.25,
  py: 0.7,
  border: 0,
  appearance: 'none',
  cursor: 'pointer',
  borderRadius: 99,
  transition: 'background-color .16s ease, color .16s ease',
} as const;

function ImageGrid({
  images,
  authorName,
  onImage,
}: {
  images: NoteImage[];
  authorName: string;
  onImage?: (images: NoteImage[], index: number) => void;
}) {
  const { t } = useLocalization();
  const count = images.length;
  const singleVideo = count === 1 && isVideoMedia(images[0]);
  const itemSx = {
    position: 'relative',
    display: 'block',
    p: 0,
    border: 0,
    overflow: 'hidden',
    cursor: onImage ? 'zoom-in' : 'default',
    bgcolor: 'action.hover',
    borderRadius: 3.5,
    minHeight: 0,
    '& img': {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      display: 'block',
      transition: 'transform .35s ease',
    },
    '& video': {
      width: '100%',
      height: '100%',
      objectFit: 'contain',
      display: 'block',
      bgcolor: '#000',
    },
    '&:hover img': { transform: onImage ? 'scale(1.015)' : 'none' },
  } as const;

  return (
    <Box
      sx={{
        mt: 1.4,
        display: 'grid',
        gap: 0.6,
        borderRadius: 3.5,
        overflow: 'hidden',
        gridTemplateColumns: count === 1 ? '1fr' : count === 3 ? '1.35fr 1fr' : '1fr 1fr',
        ...(count === 1
          ? { '& > *': { aspectRatio: singleVideo ? '16 / 9' : '16 / 10', maxHeight: 420 } }
          : count === 3
            ? { gridTemplateRows: '1fr 1fr', height: { xs: 280, sm: 340 }, '& > *:first-of-type': { gridRow: 'span 2' } }
            : { '& > *': { aspectRatio: count === 2 ? '1 / 0.9' : '1 / 1' } }),
      }}
    >
      {images.map((image, index) => {
        if (isVideoMedia(image)) {
          return (
            <Box
              key={image.id}
              sx={{ ...itemSx, cursor: 'default' }}
              onClick={(event: MouseEvent) => event.stopPropagation()}
            >
              <VideoPlayer
                src={image.url}
                label={t('notes.card.videoAlt', { index: index + 1, name: authorName })}
              />
            </Box>
          );
        }
        return (
          <Box
            component="button"
            type="button"
            key={image.id}
            sx={itemSx}
            aria-label={t('notes.card.openImage', { index: index + 1, count })}
            onClick={(event: MouseEvent) => {
              event.stopPropagation();
              onImage?.(images, index);
            }}
          >
            <Box
              component="img"
              src={image.url}
              alt={t('notes.card.imageAlt', { index: index + 1, name: authorName })}
              loading="lazy"
              decoding="async"
            />
          </Box>
        );
      })}
    </Box>
  );
}

function ActionButton({
  label,
  count,
  active,
  color,
  onClick,
  children,
}: {
  label: string;
  count?: number;
  active?: boolean;
  color: string;
  onClick?: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  const { t, locale } = useLocalization();
  const theme = useTheme();
  return (
    <Tooltip title={label} enterDelay={600}>
      <Box
        component="button"
        type="button"
        aria-label={count ? t('notes.card.actionCount', { label, count }) : label}
        aria-pressed={active}
        onClick={onClick}
        sx={{
          ...actionSx,
          color: active ? color : 'text.secondary',
          bgcolor: 'transparent',
          '&:hover': {
            color,
            bgcolor: alpha(color, theme.palette.mode === 'light' ? 0.09 : 0.16),
          },
        }}
      >
        {children}
        {typeof count === 'number' && count > 0 && (
          <Box component="span" sx={{ minWidth: 10, textAlign: 'left' }}>
            {compactNumber(count, locale)}
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

export function NoteCard({
  note,
  onToggle,
  onImage,
  onToast,
  onReply,
  variant = 'feed',
}: Props) {
  const { t, locale } = useLocalization();
  const theme = useTheme();
  const { navigate } = useRouter();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const detailPath = `/catatan/${encodeURIComponent(note.id)}`;
  const focus = variant === 'focus';

  const openDetail = () => {
    if (window.getSelection()?.toString()) return;
    navigate(detailPath);
  };

  const copyLink = async () => {
    setMenuAnchor(null);
    const url = `${window.location.origin}${detailPath}`;
    try {
      await navigator.clipboard.writeText(url);
      onToast?.(t('notes.card.linkCopied'));
    } catch {
      onToast?.(t('notes.card.copyBlocked'));
    }
  };

  return (
    <Box
      component="article"
      onClick={openDetail}
      sx={{
        position: 'relative',
        display: 'flex',
        gap: 1.5,
        px: { xs: 2, sm: 2.5 },
        py: focus ? 2 : 1.9,
        cursor: 'pointer',
        transition: 'background-color .16s ease',
        '&:hover': { bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'light' ? 0.025 : 0.045) },
        '&:hover .note-more': { opacity: 1 },
        ...(variant === 'ancestor'
          ? { bgcolor: alpha(theme.palette.text.primary, 0.018) }
          : {}),
      }}
    >
      <Link
        to="/tigefa"
        aria-label={t('shell.profile.namedAria', { name: note.author.name })}
        onClick={(event) => event.stopPropagation()}
        sx={{ flexShrink: 0, height: 'fit-content', borderRadius: '50%', display: 'inline-flex' }}
      >
        <InitialAvatar name={note.author.name} size={focus ? 46 : 42} src={note.author.picture} />
      </Link>

      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, minWidth: 0 }}>
          <Link
            to="/tigefa"
            onClick={(event) => event.stopPropagation()}
            sx={{
              fontWeight: 700,
              fontSize: '0.93rem',
              color: 'text.primary',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
            }}
          >
            {note.author.name}
          </Link>
          <Typography
            component="span"
            sx={{ color: 'text.secondary', fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            @{note.author.handle}
          </Typography>
          <Typography component="span" sx={{ color: 'text.secondary', fontSize: '0.8rem', flexShrink: 0 }}>
            ·
          </Typography>
          <Tooltip title={fullDate(note.createdAt, locale)} enterDelay={400}>
            <Typography component="span" sx={{ color: 'text.secondary', fontSize: '0.82rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
              {relativeTime(note.createdAt, locale)}
            </Typography>
          </Tooltip>
          <Box sx={{ flex: 1 }} />
          <IconButton
            className="note-more"
            size="small"
            aria-label={t('notes.card.moreOptions')}
            onClick={(event) => {
              event.stopPropagation();
              setMenuAnchor(event.currentTarget);
            }}
            sx={{
              ml: 0.25,
              mr: -0.75,
              color: 'text.secondary',
              opacity: { xs: 0.72, sm: 0 },
              transition: 'opacity .16s ease, background-color .16s ease',
              '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.1) },
            }}
          >
            <MoreHorizRoundedIcon fontSize="small" />
          </IconButton>
        </Box>

        {note.parentId && variant === 'feed' && (
          <Typography sx={{ fontSize: '0.76rem', color: 'text.secondary', mt: 0.25, mb: 0.4 }}>
            {t('notes.card.replyToOther')}
          </Typography>
        )}

        <Box sx={{ mt: 0.55 }}>
          {note.body ? <NoteBody body={note.body} size={focus ? 'lg' : variant === 'reply' ? 'sm' : 'md'} /> : null}
        </Box>

        {note.images.length > 0 && (
          <ImageGrid images={note.images} authorName={note.author.name} onImage={onImage} />
        )}

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            mt: 1.05,
            ml: -1.1,
            mr: { xs: -0.5, sm: 2.5 },
            maxWidth: 440,
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <ActionButton
            label={t('notes.card.reply')}
            count={note.replyCount}
            color={theme.palette.primary.main}
            onClick={() => (onReply ? onReply(note) : navigate(detailPath))}
          >
            <ChatBubbleOutlineRoundedIcon sx={{ fontSize: 18 }} />
          </ActionButton>
          <ActionButton
            label={note.liked ? t('notes.card.unlike') : t('notes.card.like')}
            count={note.likeCount}
            active={note.liked}
            color={theme.palette.mode === 'light' ? '#D63C5E' : '#FF7D9A'}
            onClick={() => onToggle?.(note, 'like')}
          >
            {note.liked ? <FavoriteRoundedIcon sx={{ fontSize: 18 }} /> : <FavoriteBorderRoundedIcon sx={{ fontSize: 18 }} />}
          </ActionButton>
          <ActionButton
            label={note.bookmarked ? t('notes.card.unsave') : t('notes.card.save')}
            count={note.bookmarkCount}
            active={note.bookmarked}
            color={theme.palette.primary.main}
            onClick={() => onToggle?.(note, 'bookmark')}
          >
            {note.bookmarked ? <BookmarkRoundedIcon sx={{ fontSize: 18 }} /> : <BookmarkBorderRoundedIcon sx={{ fontSize: 18 }} />}
          </ActionButton>
          <ActionButton
            label={t('notes.card.copyLink')}
            color={theme.palette.primary.main}
            onClick={() => {
              void copyLink();
            }}
          >
            <IosShareRoundedIcon sx={{ fontSize: 17 }} />
          </ActionButton>
        </Box>

        {focus && (
          <Typography sx={{ mt: 1.4, fontSize: '0.77rem', color: 'text.secondary' }}>
            {t('notes.card.focusDate', {
              date: fullDate(note.createdAt, locale),
              zone: timeZoneLabel(locale),
            })}
          </Typography>
        )}
      </Box>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
        onClick={(event) => event.stopPropagation()}
        slotProps={{ paper: { sx: { minWidth: 180 } } }}
      >
        <MenuItem dense onClick={() => { setMenuAnchor(null); navigate(detailPath); }}>
          {t('notes.card.viewThread')}
        </MenuItem>
        <MenuItem dense onClick={() => { void copyLink(); }}>
          {t('notes.card.copyLink')}
        </MenuItem>
      </Menu>
    </Box>
  );
}
