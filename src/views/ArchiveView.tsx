import { useEffect } from 'react';
import { Box, Button, Divider, Paper, Typography, alpha, useTheme } from '@mui/material';
import CloudDownloadRoundedIcon from '@mui/icons-material/CloudDownloadRounded';
import FolderZipOutlinedIcon from '@mui/icons-material/FolderZipOutlined';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import type { MetaResponse } from '../shared/types';
import { PageHeader } from '../components/FeedStates';
import { compactNumber } from '../lib/format';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  meta: MetaResponse;
  onToast: (message: string) => void;
}

function CodeBlock({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Box
      component="pre"
      sx={{
        m: 0,
        p: 1.6,
        borderRadius: 2.5,
        overflowX: 'auto',
        bgcolor: theme.palette.mode === 'light' ? '#101823' : '#070C12',
        color: '#DDE7F5',
        fontSize: '0.78rem',
        lineHeight: 1.65,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        border: '1px solid',
        borderColor: theme.palette.mode === 'light' ? 'transparent' : 'divider',
        '& code': { fontFamily: 'inherit' },
      }}
    >
      <code>{children}</code>
    </Box>
  );
}

export function ArchiveView({ meta, onToast }: Props) {
  const theme = useTheme();
  const { t, locale } = useLocalization();

  useEffect(() => {
    document.title = t('pages.archive.documentTitle');
  }, [t]);

  const exportContents = [
    t('pages.archive.export.item.raw'),
    t('pages.archive.export.item.markdown'),
    t('pages.archive.export.item.sql'),
    t('pages.archive.export.item.media'),
    t('pages.archive.export.item.readme'),
  ];

  const sourceContents = [
    t('pages.archive.source.item.stack'),
    t('pages.archive.source.item.lockfile'),
    t('pages.archive.source.item.guide'),
    t('pages.archive.source.item.seed'),
  ];

  return (
    <>
      <PageHeader back title={t('pages.archive.title')} subtitle={t('pages.archive.subtitle')} />

      <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2.5, display: 'flex', flexDirection: 'column', gap: 2.4 }}>
        <Box>
          <Typography
            component="p"
            sx={{
              fontFamily: '"Newsreader Variable", Georgia, serif',
              fontSize: { xs: 25, sm: 29 },
              lineHeight: 1.22,
              letterSpacing: '-0.025em',
              color: 'text.primary',
              m: 0,
              maxWidth: 520,
            }}
          >
            {t('pages.archive.lead')}
          </Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', lineHeight: 1.65, mt: 1 }}>
            {t('pages.archive.intro')}
          </Typography>
        </Box>

        <Paper
          variant="outlined"
          sx={{
            p: { xs: 2.1, sm: 2.5 },
            borderRadius: 3.5,
            borderColor: theme.palette.mode === 'light' ? '#C9D8F4' : '#294476',
            background:
              theme.palette.mode === 'light'
                ? 'linear-gradient(155deg, #FFFFFF 0%, #F2F6FF 100%)'
                : 'linear-gradient(155deg, #111C2D 0%, #0F1E37 100%)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1.2 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2.2,
                display: 'grid',
                placeItems: 'center',
                bgcolor: alpha(theme.palette.primary.main, 0.12),
                color: 'primary.main',
                flexShrink: 0,
              }}
            >
              <FolderZipOutlinedIcon />
            </Box>
            <Box>
              <Typography component="h2" sx={{ fontWeight: 750, fontSize: '1rem', lineHeight: 1.25 }}>
                {t('pages.archive.export.heading')}
              </Typography>
              <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>
                {t('pages.archive.export.meta', {
                  notes: compactNumber(meta.stats.notes, locale),
                  replies: compactNumber(meta.stats.replies, locale),
                })}
              </Typography>
            </Box>
          </Box>

          <Typography sx={{ color: 'text.secondary', fontSize: '0.86rem', lineHeight: 1.65, mb: 1.3 }}>
            {t('pages.archive.export.body.before')}{' '}
            <Box component="code" sx={{ fontWeight: 700, color: 'text.primary' }}>notes.zip</Box>{' '}
            {t('pages.archive.export.body.after')}
          </Typography>

          <Box component="ul" sx={{ m: 0, pl: 0, listStyle: 'none', display: 'grid', gap: 0.85 }}>
            {exportContents.map((item) => (
              <Box component="li" key={item} sx={{ display: 'flex', gap: 0.9, alignItems: 'flex-start' }}>
                <CheckCircleOutlineRoundedIcon sx={{ fontSize: 17, color: 'primary.main', mt: 0.15, flexShrink: 0 }} />
                <Typography sx={{ fontSize: '0.83rem', lineHeight: 1.5, color: 'text.secondary' }}>{item}</Typography>
              </Box>
            ))}
          </Box>

          <Button
            component="a"
            href={meta.archive.exportUrl}
            download="notes.zip"
            variant="contained"
            fullWidth
            startIcon={<CloudDownloadRoundedIcon />}
            onClick={() => onToast(t('pages.archive.export.toast'))}
            sx={{ mt: 2, py: 1.15 }}
          >
            {t('pages.archive.export.button')}
          </Button>
        </Paper>

        <Paper variant="outlined" sx={{ p: { xs: 2.1, sm: 2.5 }, borderRadius: 3.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1.2 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2.2,
                display: 'grid',
                placeItems: 'center',
                bgcolor: alpha(theme.palette.secondary.main, 0.22),
                color: theme.palette.mode === 'light' ? '#7A5600' : '#F4C95D',
                flexShrink: 0,
              }}
            >
              <TerminalRoundedIcon />
            </Box>
            <Box>
              <Typography component="h2" sx={{ fontWeight: 750, fontSize: '1rem', lineHeight: 1.25 }}>
                {t('pages.archive.source.heading')}
              </Typography>
              <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>
                {t('pages.archive.source.meta')}
              </Typography>
            </Box>
          </Box>

          <Box component="ul" sx={{ m: 0, pl: 0, listStyle: 'none', display: 'grid', gap: 0.85 }}>
            {sourceContents.map((item) => (
              <Box component="li" key={item} sx={{ display: 'flex', gap: 0.9, alignItems: 'flex-start' }}>
                <CheckCircleOutlineRoundedIcon sx={{ fontSize: 17, color: 'secondary.main', mt: 0.15, flexShrink: 0, filter: theme.palette.mode === 'light' ? 'brightness(.72)' : 'none' }} />
                <Typography sx={{ fontSize: '0.83rem', lineHeight: 1.5, color: 'text.secondary' }}>{item}</Typography>
              </Box>
            ))}
          </Box>

          <Button
            component="a"
            href={meta.archive.sourceZip}
            download="notes-project.zip"
            variant="outlined"
            fullWidth
            startIcon={<CloudDownloadRoundedIcon />}
            sx={{ mt: 2, py: 1.1 }}
          >
            {t('pages.archive.source.button')}
          </Button>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.74rem', mt: 0.9, lineHeight: 1.5 }}>
            {t('pages.archive.source.note')}
          </Typography>
        </Paper>

        <Box>
          <Typography component="h2" sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 23, fontWeight: 540, letterSpacing: '-0.02em', mb: 1.2 }}>
            {t('pages.archive.guide.heading')}
          </Typography>
          <Box sx={{ display: 'grid', gap: 1.8 }}>
            <Box>
              <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, mb: 0.7 }}>{t('pages.archive.guide.step1')}</Typography>
              <CodeBlock>{`mkdir -p ~/Projects/tigefa-notes\ncd ~/Projects/tigefa-notes\nunzip ~/Downloads/notes-project.zip\nnpm install`}</CodeBlock>
            </Box>
            <Box>
              <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, mb: 0.7 }}>{t('pages.archive.guide.step2')}</Typography>
              <CodeBlock>{`npm run dev\n${t('pages.archive.guide.step2.comment')}`}</CodeBlock>
              <Typography sx={{ color: 'text.secondary', fontSize: '0.78rem', lineHeight: 1.55, mt: 0.7 }}>
                {t('pages.archive.guide.step2.note')}
              </Typography>
            </Box>
            <Box>
              <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, mb: 0.7 }}>{t('pages.archive.guide.step3')}</Typography>
              <CodeBlock>{`${t('pages.archive.guide.step3.comment')}\nnpx wrangler d1 execute tigefa-notes --local --file=data/notes.sql\nbash restore-media.sh --local`}</CodeBlock>
              <Typography sx={{ color: 'text.secondary', fontSize: '0.78rem', lineHeight: 1.55, mt: 0.7 }}>
                {t('pages.archive.guide.step3.before')}{' '}
                <Box component="code" sx={{ fontWeight: 700 }}>--local</Box>{' '}
                {t('pages.archive.guide.step3.between')}{' '}
                <Box component="code" sx={{ fontWeight: 700 }}>--remote</Box>{' '}
                {t('pages.archive.guide.step3.after')}{' '}
                <Box component="code" sx={{ fontWeight: 700 }}>wrangler.jsonc</Box>.
              </Typography>
            </Box>
          </Box>
        </Box>

        <Divider />
        <Typography sx={{ color: 'text.secondary', fontSize: '0.76rem', lineHeight: 1.6, pb: 1 }}>
          {t('pages.archive.customDomain.label')}{' '}
          <Box component="code" sx={{ fontWeight: 700 }}>tigefa.top</Box>.{' '}
          {t('pages.archive.customDomain.before')}{' '}
          <Box component="code" sx={{ fontWeight: 700 }}>custom_domain</Box>{' '}
          {t('pages.archive.customDomain.after')}
        </Typography>
      </Box>
    </>
  );
}
