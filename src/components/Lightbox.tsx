import { useEffect } from 'react';
import { Box, Dialog, IconButton, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { isVideoMedia, type NoteImage } from '../shared/types';
import { useLocalization } from '../localization/LocalizationContext';
import { VideoPlayer } from './VideoPlayer';

interface Props {
  images: NoteImage[];
  index: number;
  onChange: (index: number) => void;
  onClose: () => void;
}

const navButtonSx = {
  color: '#fff',
  bgcolor: 'rgba(14,20,32,.58)',
  backdropFilter: 'blur(8px)',
  border: '1px solid rgba(255,255,255,.16)',
  '&:hover': { bgcolor: 'rgba(14,20,32,.82)' },
} as const;

export function Lightbox({ images, index, onChange, onClose }: Props) {
  const { t } = useLocalization();
  const open = images.length > 0;
  const count = images.length;
  const image = open ? images[Math.min(index, count - 1)] : null;
  const video = image ? isVideoMedia(image) : false;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (count < 2) return;
      if (event.key === 'ArrowRight') onChange((index + 1) % count);
      if (event.key === 'ArrowLeft') onChange((index - 1 + count) % count);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, count, index, onChange]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      aria-label={t('notes.lightbox.previewAria')}
      slotProps={{
        backdrop: { sx: { bgcolor: 'rgba(4,7,13,.9)', backdropFilter: 'blur(8px)' } },
        paper: {
          sx: {
            bgcolor: 'transparent',
            boxShadow: 'none',
            m: { xs: 1, sm: 3 },
            maxWidth: 'min(1120px, 96vw)',
            overflow: 'visible',
          },
        },
      }}
    >
      {image && (
        <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fff' }}>
            <Typography sx={{ fontSize: '0.82rem', fontWeight: 650, color: 'rgba(255,255,255,.86)', px: 0.5 }}>
              {index + 1} / {count}
            </Typography>
            <IconButton aria-label={t('notes.lightbox.close')} onClick={onClose} sx={navButtonSx}>
              <CloseRoundedIcon />
            </IconButton>
          </Box>

          <Box sx={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {count > 1 && (
              <IconButton
                aria-label={t('notes.lightbox.previous')}
                onClick={() => onChange((index - 1 + count) % count)}
                sx={{ ...navButtonSx, position: 'absolute', left: { xs: 4, sm: 12 }, zIndex: 2 }}
              >
                <ChevronLeftRoundedIcon />
              </IconButton>
            )}
            {video ? (
              <VideoPlayer
                src={image.url}
                label={t('notes.lightbox.videoAlt', { index: index + 1, count })}
                variant="lightbox"
              />
            ) : (
              <Box
                component="img"
                src={image.url}
                alt={t('notes.lightbox.imageAlt', { index: index + 1, count })}
                sx={{
                  display: 'block',
                  maxWidth: '100%',
                  maxHeight: { xs: '72vh', sm: '78vh' },
                  width: 'auto',
                  height: 'auto',
                  objectFit: 'contain',
                  borderRadius: { xs: 2, sm: 3 },
                  boxShadow: '0 24px 80px rgba(0,0,0,.45)',
                  bgcolor: '#0c121d',
                }}
              />
            )}
            {count > 1 && (
              <IconButton
                aria-label={t('notes.lightbox.next')}
                onClick={() => onChange((index + 1) % count)}
                sx={{ ...navButtonSx, position: 'absolute', right: { xs: 4, sm: 12 }, zIndex: 2 }}
              >
                <ChevronRightRoundedIcon />
              </IconButton>
            )}
          </Box>

          {count > 1 && (
            <Box sx={{ display: 'flex', gap: 0.8, py: 0.5 }}>
              {images.map((item, itemIndex) => (
                <Box
                  component="button"
                  type="button"
                  key={item.id}
                  aria-label={t('notes.lightbox.goTo', { index: itemIndex + 1 })}
                  aria-current={itemIndex === index}
                  onClick={() => onChange(itemIndex)}
                  sx={{
                    width: itemIndex === index ? 22 : 8,
                    height: 8,
                    p: 0,
                    border: 0,
                    borderRadius: 99,
                    cursor: 'pointer',
                    bgcolor: itemIndex === index ? '#F4C95D' : 'rgba(255,255,255,.36)',
                    transition: 'width .2s ease, background-color .2s ease',
                  }}
                />
              ))}
            </Box>
          )}
        </Box>
      )}
    </Dialog>
  );
}
