import { Box } from '@mui/material';
import { Link } from '../lib/router';
import { useLocalization } from '../localization/LocalizationContext';

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      <rect width="64" height="64" rx="18" fill="var(--app-cobalt)" />
      <path
        d="M18 20.5A3.5 3.5 0 0 1 21.5 17h21a3.5 3.5 0 0 1 3.5 3.5v16.2a3.5 3.5 0 0 1-1.02 2.47l-7.81 7.81A3.5 3.5 0 0 1 34.7 48H21.5A3.5 3.5 0 0 1 18 44.5v-24Z"
        fill="#fff"
      />
      <path
        d="M44 40h-6.5a3.5 3.5 0 0 0-3.5 3.5V48"
        fill="none"
        stroke="var(--app-cobalt)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M24.5 25.5h15M24.5 31h11" stroke="var(--app-cobalt)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="45" cy="18" r="7" fill="var(--app-gold)" />
    </svg>
  );
}

export function Brand({ compact = false, showMark = true }: { compact?: boolean; showMark?: boolean }) {
  const { t } = useLocalization();
  return (
    <Link
      to="/"
      aria-label={t('pages.brand.homeAria')}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 1.15,
        color: 'text.primary',
        '&:hover .brand-dot': { transform: 'translateY(-2px)' },
      }}
    >
      {showMark && <BrandMark />}
      {!compact && (
        <Box
          component="span"
          sx={{
            fontFamily: '"Newsreader Variable", Georgia, serif',
            fontSize: 27,
            fontWeight: 550,
            letterSpacing: '-0.035em',
            lineHeight: 1,
            display: 'inline-flex',
            alignItems: 'baseline',
          }}
        >
          catatan
          <Box
            component="span"
            className="brand-dot"
            sx={{
              width: 7,
              height: 7,
              ml: 0.35,
              borderRadius: '50%',
              bgcolor: 'secondary.main',
              display: 'inline-block',
              transition: 'transform .2s ease',
            }}
          />
        </Box>
      )}
    </Link>
  );
}
