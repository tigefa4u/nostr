import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import { Box, CircularProgress, IconButton, Typography } from '@mui/material';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded';
import FullscreenRoundedIcon from '@mui/icons-material/FullscreenRounded';
import FullscreenExitRoundedIcon from '@mui/icons-material/FullscreenExitRounded';
import { BrandMark } from './Brand';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  src: string;
  label: string;
  /** Lightbox menampilkan pemutar mengikuti rasio video; kartu catatan mengisi sel grid. */
  variant?: 'embedded' | 'lightbox';
}

const controlButtonSx = {
  p: 0.35,
  color: '#fff',
  flexShrink: 0,
  '&:hover': { bgcolor: 'rgba(255,255,255,.16)' },
  '& svg': { fontSize: 20 },
} as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}

/** Pemutar video tertanam dengan kontrol dan warna identitas catatan. */
export function VideoPlayer({ src, label, variant = 'embedded' }: Props) {
  const { t } = useLocalization();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  };

  const seek = (event: ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Number(event.target.value);
    video.currentTime = Number.isFinite(next) ? next : 0;
    setCurrent(video.currentTime);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement === container) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void container.requestFullscreen().catch(() => undefined);
    }
  };

  const stopNavigation = (event: MouseEvent) => event.stopPropagation();
  const progress = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;
  const rangeBackground = `linear-gradient(to right, var(--app-gold) ${progress}%, rgba(255,255,255,.28) ${progress}%)`;
  const lightbox = variant === 'lightbox';

  return (
    <Box
      ref={containerRef}
      className="video-player"
      onClick={stopNavigation}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        bgcolor: '#05080f',
        ...(lightbox
          ? {
              display: 'inline-flex',
              maxWidth: '100%',
              maxHeight: { xs: '72vh', sm: '78vh' },
              borderRadius: { xs: 2, sm: 3 },
              boxShadow: '0 24px 80px rgba(0,0,0,.45)',
            }
          : {
              width: '100%',
              height: '100%',
              minHeight: 0,
              containerType: 'inline-size',
              '@container (max-width: 220px)': {
                '.video-player__time': { display: 'none' },
              },
            }),
        '&:fullscreen': {
          width: '100vw',
          height: '100vh',
          maxWidth: 'none',
          maxHeight: 'none',
          borderRadius: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        },
      }}
    >
      <Box
        ref={videoRef}
        component="video"
        src={src}
        playsInline
        preload="metadata"
        aria-label={label}
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onPlay={() => {
          setPlaying(true);
          setWaiting(false);
        }}
        onPlaying={() => setWaiting(false)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrent(0);
        }}
        onWaiting={() => setWaiting(true)}
        onCanPlay={() => setWaiting(false)}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
        sx={{
          display: 'block',
          bgcolor: '#000',
          cursor: 'pointer',
          ...(lightbox
            ? {
                maxWidth: '100%',
                maxHeight: { xs: '72vh', sm: '78vh' },
                width: 'auto',
                height: 'auto',
              }
            : {
                width: '100%',
                height: '100%',
                objectFit: 'contain',
              }),
          '&:fullscreen': { width: '100%', height: '100%', objectFit: 'contain' },
        }}
      />

      <Box
        sx={{
          position: 'absolute',
          top: 8,
          left: 8,
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          gap: 0.55,
          px: 0.75,
          py: 0.35,
          borderRadius: 99,
          bgcolor: 'rgba(8,12,20,.55)',
          border: '1px solid rgba(255,255,255,.15)',
          backdropFilter: 'blur(8px)',
          pointerEvents: 'none',
        }}
      >
        <BrandMark size={16} />
        <Box
          component="span"
          sx={{
            fontFamily: '"Newsreader Variable", Georgia, serif',
            fontStyle: 'italic',
            fontWeight: 600,
            fontSize: '0.76rem',
            letterSpacing: '-0.02em',
            lineHeight: 1,
            color: '#fff',
          }}
        >
          catatan
        </Box>
        <Box component="span" sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: 'var(--app-gold)' }} />
      </Box>

      {waiting ? (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
          }}
        >
          <CircularProgress size={28} aria-label={t('notes.video.loading')} sx={{ color: 'var(--app-gold)' }} />
        </Box>
      ) : !playing ? (
        <IconButton
          aria-label={t('notes.video.play')}
          onClick={togglePlay}
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 2,
            width: 52,
            height: 52,
            bgcolor: 'var(--app-cobalt)',
            color: '#fff',
            border: '2px solid var(--app-gold)',
            boxShadow: '0 10px 30px rgba(0,0,0,.38)',
            transition: 'transform .16s ease',
            '&:hover': { bgcolor: 'var(--app-cobalt)', transform: 'translate(-50%, -50%) scale(1.06)' },
          }}
        >
          <PlayArrowRoundedIcon sx={{ fontSize: 32, ml: '2px' }} />
        </IconButton>
      ) : null}

      <Box
        sx={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 3,
          px: 0.9,
          pt: 2.4,
          pb: 0.65,
          display: 'flex',
          flexDirection: 'column',
          gap: 0.2,
          background: 'linear-gradient(to top, rgba(4,7,13,.9), rgba(4,7,13,.42) 62%, transparent)',
        }}
      >
        <Box
          component="input"
          type="range"
          min={0}
          max={duration || 0}
          step={0.01}
          value={Math.min(current, duration || 0)}
          onChange={seek}
          aria-label={t('notes.video.seek')}
          aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
          sx={{
            display: 'block',
            width: '100%',
            height: 16,
            p: 0,
            m: 0,
            cursor: 'pointer',
            appearance: 'none',
            WebkitAppearance: 'none',
            bgcolor: 'transparent',
            '&::-webkit-slider-runnable-track': {
              height: 4,
              borderRadius: 99,
              background: rangeBackground,
            },
            '&::-webkit-slider-thumb': {
              WebkitAppearance: 'none',
              appearance: 'none',
              width: 11,
              height: 11,
              mt: '-3.5px',
              borderRadius: '50%',
              bgcolor: '#fff',
              border: '2px solid var(--app-gold)',
              boxShadow: '0 1px 4px rgba(0,0,0,.45)',
            },
            '&::-moz-range-track': {
              height: 4,
              borderRadius: 99,
              background: rangeBackground,
            },
            '&::-moz-range-thumb': {
              width: 9,
              height: 9,
              borderRadius: '50%',
              bgcolor: '#fff',
              border: '2px solid var(--app-gold)',
              boxShadow: '0 1px 4px rgba(0,0,0,.45)',
            },
            '&:focus-visible': { outline: '2px solid var(--app-gold)', outlineOffset: 2, borderRadius: 99 },
          }}
        />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3, minWidth: 0 }}>
          <IconButton
            aria-label={playing ? t('notes.video.pause') : t('notes.video.play')}
            onClick={togglePlay}
            sx={controlButtonSx}
          >
            {playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
          </IconButton>
          <Typography
            component="span"
            className="video-player__time"
            sx={{
              fontSize: '0.68rem',
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
              color: 'rgba(255,255,255,.88)',
              whiteSpace: 'nowrap',
              ml: 0.2,
            }}
          >
            {formatTime(current)} / {formatTime(duration)}
          </Typography>
          <Box sx={{ flex: 1 }} />
          <IconButton
            aria-label={muted ? t('notes.video.unmute') : t('notes.video.mute')}
            onClick={toggleMute}
            sx={controlButtonSx}
          >
            {muted ? <VolumeOffRoundedIcon /> : <VolumeUpRoundedIcon />}
          </IconButton>
          <IconButton
            aria-label={fullscreen ? t('notes.video.exitFullscreen') : t('notes.video.fullscreen')}
            onClick={toggleFullscreen}
            sx={controlButtonSx}
          >
            {fullscreen ? <FullscreenExitRoundedIcon /> : <FullscreenRoundedIcon />}
          </IconButton>
        </Box>
      </Box>
    </Box>
  );
}
