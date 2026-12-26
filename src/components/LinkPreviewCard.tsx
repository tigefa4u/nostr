import { useEffect, useState } from 'react';
import { Box, Typography, alpha } from '@mui/material';
import type { LinkPreview as LinkPreviewData } from '../shared/types';
import { fetchLinkPreview } from '../lib/api';

const previewCache = new Map<string, Promise<LinkPreviewData | null>>();
const MAX_CACHE_ENTRIES = 120;

function loadPreview(url: string): Promise<LinkPreviewData | null> {
  const existing = previewCache.get(url);
  if (existing) return existing;

  const request = fetchLinkPreview(url)
    .then((preview) => (preview.title || preview.description || preview.image ? preview : null))
    .catch(() => {
      previewCache.delete(url);
      return null;
    });
  previewCache.set(url, request);
  if (previewCache.size > MAX_CACHE_ENTRIES) {
    const oldest = previewCache.keys().next().value;
    if (oldest !== undefined) previewCache.delete(oldest);
  }
  return request;
}

/** Kartu pratinjau Open Graph yang dimuat malas untuk satu URL di catatan. */
export function LinkPreviewCard({ url }: { url: string }) {
  const [preview, setPreview] = useState<LinkPreviewData | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setPreview(null);
    setImageFailed(false);
    void loadPreview(url).then((data) => {
      if (active) setPreview(data);
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!preview) return null;

  let hostname = '';
  try {
    hostname = new URL(preview.url).hostname.replace(/^www\./i, '');
  } catch {
    hostname = '';
  }
  const source = preview.siteName || hostname;
  const title = preview.title || hostname || preview.url;
  const showImage = Boolean(preview.image) && !imageFailed;

  return (
    <Box
      component="a"
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      onClick={(event) => event.stopPropagation()}
      sx={{
        mt: 1.4,
        minHeight: 92,
        display: 'flex',
        alignItems: 'stretch',
        gap: 1.1,
        overflow: 'hidden',
        textDecoration: 'none',
        color: 'inherit',
        bgcolor: (theme) => alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.035 : 0.025),
        border: 1,
        borderColor: 'divider',
        borderRadius: 2.5,
        transition: 'border-color .16s ease, background-color .16s ease',
        '&:hover': {
          borderColor: 'primary.main',
          bgcolor: (theme) => alpha(theme.palette.primary.main, 0.06),
        },
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      <Box
        sx={{
          minWidth: 0,
          flex: 1,
          px: 1.3,
          py: 1.15,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 0.3,
        }}
      >
        {source ? (
          <Typography
            component="span"
            sx={{
              fontSize: '0.66rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              lineHeight: 1.3,
              color: 'text.secondary',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {source}
          </Typography>
        ) : null}
        <Typography
          component="span"
          sx={{
            fontSize: '0.9rem',
            fontWeight: 650,
            lineHeight: 1.32,
            color: 'text.primary',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {title}
        </Typography>
        {preview.description ? (
          <Typography
            component="span"
            sx={{
              fontSize: '0.78rem',
              lineHeight: 1.4,
              color: 'text.secondary',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {preview.description}
          </Typography>
        ) : null}
      </Box>
      {showImage && preview.image ? (
        <Box
          component="img"
          src={preview.image}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          sx={{
            width: { xs: 92, sm: 124 },
            minWidth: { xs: 92, sm: 124 },
            objectFit: 'cover',
            display: 'block',
            bgcolor: 'action.hover',
          }}
        />
      ) : null}
    </Box>
  );
}
