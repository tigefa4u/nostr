import type { ReactNode } from 'react';
import { Box, Button, IconButton, Skeleton, Typography, alpha, useTheme } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useRouter } from '../lib/router';
import { useLocalization } from '../localization/LocalizationContext';

export function FeedSkeleton({ count = 3 }: { count?: number }) {
  const { t } = useLocalization();
  return (
    <Box aria-label={t('notes.feed.loadingAria')} aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <Box
          key={index}
          sx={{ display: 'flex', gap: 1.5, px: { xs: 2, sm: 2.5 }, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Skeleton variant="circular" width={42} height={42} />
          <Box sx={{ flex: 1 }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Skeleton variant="text" width={92} height={22} />
              <Skeleton variant="text" width={104} height={20} />
            </Box>
            <Skeleton variant="text" width="94%" height={24} sx={{ mt: 0.6 }} />
            <Skeleton variant="text" width="78%" height={24} />
            {index === 0 && <Skeleton variant="text" width="46%" height={24} />}
            <Box sx={{ display: 'flex', gap: 3.5, mt: 1 }}>
              {[0, 1, 2, 3].map((item) => (
                <Skeleton key={item} variant="rounded" width={34} height={20} />
              ))}
            </Box>
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useLocalization();
  return (
    <Box sx={{ px: 3, py: 6, textAlign: 'center' }}>
      <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{t('notes.feed.errorTitle')}</Typography>
      <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', mb: 2.2 }}>{message}</Typography>
      <Button variant="outlined" startIcon={<RefreshRoundedIcon />} onClick={onRetry}>
        {t('notes.feed.retry')}
      </Button>
    </Box>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Box sx={{ px: 3, py: { xs: 6, sm: 8 }, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <Box
        sx={{
          width: 58,
          height: 58,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          color: 'primary.main',
          bgcolor: alpha(theme.palette.primary.main, 0.09),
          mb: 2,
          '& svg': { fontSize: 28 },
        }}
      >
        {icon}
      </Box>
      <Typography
        component="h2"
        sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 25, fontWeight: 500, letterSpacing: '-0.02em', m: 0 }}
      >
        {title}
      </Typography>
      <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', lineHeight: 1.6, maxWidth: 360, mt: 0.8 }}>
        {description}
      </Typography>
      {action && <Box sx={{ mt: 2.2 }}>{action}</Box>}
    </Box>
  );
}

export function PageHeader({
  title,
  subtitle,
  back,
  right,
  bottom,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  bottom?: ReactNode;
}) {
  const { navigate } = useRouter();
  const { t } = useLocalization();
  const theme = useTheme();
  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: { xs: 52, md: 0 },
        zIndex: 10,
        bgcolor: alpha(theme.palette.background.paper, 0.9),
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minHeight: 60, px: { xs: 2, sm: 2.5 }, py: 1.1 }}>
        {back && (
          <IconButton
            size="small"
            aria-label={t('notes.feed.back')}
            onClick={() => {
              if (window.history.length > 1) window.history.back();
              else navigate('/');
            }}
            sx={{ ml: -0.75 }}
          >
            <ArrowBackRoundedIcon />
          </IconButton>
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            component="h1"
            sx={{
              fontFamily: '"Newsreader Variable", Georgia, serif',
              fontSize: 26,
              fontWeight: 520,
              lineHeight: 1.08,
              letterSpacing: '-0.025em',
              m: 0,
            }}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography sx={{ color: 'text.secondary', fontSize: '0.78rem', mt: 0.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {right}
      </Box>
      {bottom}
    </Box>
  );
}
