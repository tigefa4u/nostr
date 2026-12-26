import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  Link as MuiLink,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import Grid from '@mui/material/Grid';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloudQueueRoundedIcon from '@mui/icons-material/CloudQueueRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import FavoriteBorderRoundedIcon from '@mui/icons-material/FavoriteBorderRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import TagRoundedIcon from '@mui/icons-material/TagRounded';
import type { DashboardDailyPoint, DashboardRecentEvent, DashboardResponse, TrendingTag } from '../shared/types';
import { fetchDashboard } from '../lib/api';
import { compactNumber, formatNumber, fullDate, relativeTime, timeZoneLabel } from '../lib/format';
import { Link } from '../lib/router';
import { ErrorState, PageHeader } from '../components/FeedStates';
import { useLocalization, type Translate } from '../localization/LocalizationContext';
import type { Locale } from '../localization/types';
import type { TranslationKey } from '../localization/registry';

interface Props {
  onToast: (message: string) => void;
}

type ProbeState = 'checking' | 'online' | 'offline';

interface ProbeResult {
  state: ProbeState;
  latencyMs: number | null;
  checkedAt: number | null;
  messageKey: TranslationKey | null;
  message?: string;
  messageVars?: Record<string, string | number>;
}

const CHECKING_PROBE: ProbeResult = {
  state: 'checking',
  latencyMs: null,
  checkedAt: null,
  messageKey: 'dashboard.probe.checking',
};

const clockFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }),
  'en-US': new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  }),
};

const dayFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }),
  'en-US': new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }),
};

function formatBytes(bytes: number, locale: Locale): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const formatted = formatNumber(exponent === 0 ? Math.round(value) : Number(value.toFixed(1)), locale);
  return `${formatted} ${units[exponent]}`;
}

function dayLabel(date: string, locale: Locale): string {
  return dayFormats[locale].format(new Date(`${date}T12:00:00+07:00`));
}

function eventKindLabel(kind: number, t: Translate): string {
  if (kind === 0) return t('dashboard.kind.profile');
  if (kind === 1) return t('dashboard.kind.note');
  if (kind === 5) return t('dashboard.kind.delete');
  if (kind === 7) return t('dashboard.kind.like');
  if (kind === 24242) return t('dashboard.kind.auth');
  return t('dashboard.kind.other', { kind });
}

function eventSummary(event: DashboardRecentEvent, t: Translate): string {
  if (event.kind === 0) return t('dashboard.summary.profileUpdated');
  if (event.kind === 5) return t('dashboard.summary.deleteRequest');
  if (event.kind === 7) {
    return event.preview === '-' ? t('dashboard.summary.unliked') : t('dashboard.summary.liked');
  }
  return event.preview || t('dashboard.summary.noText');
}

function weeklyTrend(
  daily: DashboardDailyPoint[],
  pick: (point: DashboardDailyPoint) => number,
): { current: number; previous: number; delta: number | null } {
  const current = daily.slice(-7).reduce((sum, point) => sum + pick(point), 0);
  const previous = daily.slice(0, 7).reduce((sum, point) => sum + pick(point), 0);
  const delta =
    previous === 0 ? (current === 0 ? 0 : null) : Math.round(((current - previous) / previous) * 100);
  return { current, previous, delta };
}

function probeBlossom(url: string): Promise<ProbeResult> {
  return (async () => {
    const started = performance.now();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const latencyMs = Math.round(performance.now() - started);
      if (!response.ok) {
        return {
          state: 'offline',
          latencyMs,
          checkedAt: Date.now(),
          messageKey: null,
          message: `HTTP ${response.status}`,
        };
      }
      const payload = (await response.json().catch(() => null)) as { name?: unknown } | null;
      const name = typeof payload?.name === 'string' ? payload.name : '';
      return {
        state: 'online',
        latencyMs,
        checkedAt: Date.now(),
        messageKey: name ? null : 'dashboard.probe.endpointOk',
        message: name || undefined,
      };
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError';
      return {
        state: 'offline',
        latencyMs: null,
        checkedAt: Date.now(),
        messageKey: timedOut ? 'dashboard.probe.timeout' : 'dashboard.probe.unreachable',
      };
    } finally {
      window.clearTimeout(timer);
    }
  })();
}

function probeRelay(url: string): Promise<ProbeResult> {
  return new Promise((resolve) => {
    const started = performance.now();
    let settled = false;
    let ws: WebSocket | null = null;
    let timer = 0;
    const finish = (result: ProbeResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        // Koneksi sudah tertutup.
      }
      resolve(result);
    };
    timer = window.setTimeout(
      () =>
        finish({
          state: 'offline',
          latencyMs: null,
          checkedAt: Date.now(),
          messageKey: 'dashboard.probe.timeout',
        }),
      5000,
    );
    try {
      ws = new WebSocket(url);
      ws.onopen = () =>
        finish({
          state: 'online',
          latencyMs: Math.round(performance.now() - started),
          checkedAt: Date.now(),
          messageKey: 'dashboard.probe.handshake',
        });
      ws.onerror = () =>
        finish({
          state: 'offline',
          latencyMs: Math.round(performance.now() - started),
          checkedAt: Date.now(),
          messageKey: 'dashboard.probe.wsFailed',
        });
      ws.onclose = (event) =>
        finish({
          state: 'offline',
          latencyMs: null,
          checkedAt: Date.now(),
          messageKey: 'dashboard.probe.closed',
          messageVars: { code: event.code },
        });
    } catch {
      finish({
        state: 'offline',
        latencyMs: null,
        checkedAt: Date.now(),
        messageKey: 'dashboard.probe.invalidRelay',
      });
    }
  });
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const max = Math.max(1, ...data);
  const points = data
    .map((value, index) => {
      const x = data.length <= 1 ? 50 : 2 + (index / (data.length - 1)) * 96;
      return `${x},${28 - (value / max) * 24}`;
    })
    .join(' ');
  return (
    <Box
      component="svg"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden="true"
      sx={{ width: '100%', height: 46, display: 'block' }}
    >
      <polygon points={`2,28 ${points} 98,28`} fill={alpha(color, 0.12)} />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </Box>
  );
}

function TrendChip({ delta }: { delta: number | null }) {
  const { t } = useLocalization();
  if (delta === null) return <Chip size="small" label={t('dashboard.trend.new')} color="info" variant="outlined" />;
  const color = delta > 0 ? 'success' : delta < 0 ? 'error' : 'default';
  return <Chip size="small" color={color} label={`${delta > 0 ? '+' : ''}${delta}%`} />;
}

function StatusChip({ probe }: { probe: ProbeResult }) {
  const { t } = useLocalization();
  if (probe.state === 'checking') {
    return (
      <Chip
        size="small"
        variant="outlined"
        icon={<CircularProgress size={12} />}
        label={t('dashboard.status.checking')}
      />
    );
  }
  const online = probe.state === 'online';
  return (
    <Chip
      size="small"
      color={online ? 'success' : 'error'}
      variant={online ? 'filled' : 'outlined'}
      icon={online ? <CheckCircleRoundedIcon /> : <ErrorRoundedIcon />}
      label={online ? t('dashboard.status.online') : t('dashboard.status.offline')}
    />
  );
}

function StatCard({
  title,
  value,
  caption,
  icon,
  color,
  spark,
  trend,
}: {
  title: string;
  value: string;
  caption: string;
  icon: React.ReactNode;
  color: string;
  spark: number[];
  trend: { delta: number | null };
}) {
  return (
    <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper' }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.25 }, '&:last-child': { pb: { xs: 2, sm: 2.25 } } }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.8 }}>
          <Typography component="h2" variant="subtitle2" sx={{ color: 'text.secondary', fontWeight: 650 }}>
            {title}
          </Typography>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: 2,
              display: 'grid',
              placeItems: 'center',
              color,
              bgcolor: alpha(color, 0.1),
              '& svg': { fontSize: 18 },
            }}
          >
            {icon}
          </Box>
        </Stack>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Typography
            variant="h4"
            component="p"
            sx={{ fontWeight: 700, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}
          >
            {value}
          </Typography>
          <TrendChip delta={trend.delta} />
        </Stack>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.3 }}>
          {caption}
        </Typography>
        <Box sx={{ mt: 1.2 }}>
          <Sparkline data={spark} color={color} />
        </Box>
      </CardContent>
    </Card>
  );
}

function CopyableUrl({ url, onToast }: { url: string; onToast: (message: string) => void }) {
  const { t } = useLocalization();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      onToast(t('dashboard.toast.copied'));
    } catch {
      onToast(t('dashboard.toast.copyFailed'));
    }
  };
  return (
    <Stack
      direction="row"
      alignItems="center"
      spacing={0.75}
      sx={{
        px: 1.25,
        py: 0.5,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: (theme) => alpha(theme.palette.text.primary, 0.025),
      }}
    >
      <Typography
        component="code"
        noWrap
        sx={{
          flex: 1,
          minWidth: 0,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '0.75rem',
          color: 'text.secondary',
        }}
      >
        {url}
      </Typography>
      <Tooltip title={t('dashboard.copyUrl')}>
        <IconButton
          size="small"
          aria-label={t('dashboard.copyUrlAria', { url })}
          onClick={() => {
            void copy();
          }}
        >
          <ContentCopyRoundedIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

function ProbeLine({ probe }: { probe: ProbeResult }) {
  const { locale, t } = useLocalization();
  const message = probe.messageKey ? t(probe.messageKey, probe.messageVars) : probe.message ?? '';
  const latency = probe.state === 'online' && probe.latencyMs !== null ? ` · ${probe.latencyMs} ms` : '';
  return (
    <Typography sx={{ color: 'text.secondary', fontSize: '0.75rem', lineHeight: 1.5, mt: 1.5 }}>
      {message}
      {latency}
      {probe.checkedAt !== null
        ? t('dashboard.probe.checked', { time: relativeTime(probe.checkedAt, locale) })
        : ''}
    </Typography>
  );
}

function RelayStatusCard({
  relay,
  probe,
  onToast,
}: {
  relay: DashboardResponse['relay'];
  probe: ProbeResult;
  onToast: (message: string) => void;
}) {
  const theme = useTheme();
  const { locale, t } = useLocalization();
  return (
    <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper' }}>
      <CardContent>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1.5}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: 2.5,
                display: 'grid',
                placeItems: 'center',
                color: 'primary.main',
                bgcolor: alpha(theme.palette.primary.main, 0.1),
              }}
            >
              <HubRoundedIcon sx={{ fontSize: 21 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h3" sx={{ fontWeight: 750, fontSize: '0.95rem', lineHeight: 1.3 }}>
                {t('dashboard.relay.title')}
              </Typography>
              <Typography noWrap sx={{ color: 'text.secondary', fontSize: '0.76rem', lineHeight: 1.3 }}>
                {relay.name} · v{relay.version}
              </Typography>
            </Box>
          </Stack>
          <StatusChip probe={probe} />
        </Stack>

        <Typography
          sx={{
            color: 'text.secondary',
            fontSize: '0.8rem',
            lineHeight: 1.55,
            mt: 1.4,
          }}
        >
          {relay.description}
        </Typography>

        <Box sx={{ mt: 1.5 }}>
          <CopyableUrl url={relay.url} onToast={onToast} />
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
            gap: 1,
            mt: 1.75,
          }}
        >
          {[
            { label: t('dashboard.relay.clients'), value: formatNumber(relay.connectedClients, locale) },
            { label: t('dashboard.relay.subscriptions'), value: formatNumber(relay.activeSubscriptions, locale) },
            {
              label: t('dashboard.relay.lastEvent'),
              value: relay.lastEventAt ? relativeTime(relay.lastEventAt, locale) : '—',
            },
            { label: t('dashboard.relay.supportedNips'), value: formatNumber(relay.supportedNips.length, locale) },
          ].map((item) => (
            <Box key={item.label}>
              <Typography sx={{ fontSize: '0.66rem', color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {item.label}
              </Typography>
              <Typography sx={{ fontWeight: 700, fontSize: '0.92rem', fontVariantNumeric: 'tabular-nums' }}>
                {item.value}
              </Typography>
            </Box>
          ))}
        </Box>

        <Stack direction="row" flexWrap="wrap" gap={0.6} sx={{ mt: 1.6 }}>
          {relay.supportedNips.map((nip) => (
            <Chip
              key={nip}
              size="small"
              variant="outlined"
              label={`NIP-${String(nip).padStart(2, '0')}`}
              sx={{ height: 22, fontSize: '0.68rem' }}
            />
          ))}
          <Chip
            size="small"
            variant="outlined"
            color={relay.restrictedWrites ? 'default' : 'warning'}
            label={relay.restrictedWrites ? t('dashboard.relay.restrictedWrites') : t('dashboard.relay.openWrites')}
            sx={{ height: 22, fontSize: '0.68rem' }}
          />
          {relay.authRequired ? (
            <Chip
              size="small"
              color="warning"
              label={t('dashboard.relay.authRequired')}
              sx={{ height: 22, fontSize: '0.68rem' }}
            />
          ) : null}
        </Stack>

        <ProbeLine probe={probe} />
      </CardContent>
    </Card>
  );
}

function BlossomStatusCard({
  blossom,
  probe,
  onToast,
}: {
  blossom: DashboardResponse['blossom'];
  probe: ProbeResult;
  onToast: (message: string) => void;
}) {
  const theme = useTheme();
  const { locale, t } = useLocalization();
  return (
    <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper' }}>
      <CardContent>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1.5}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: 2.5,
                display: 'grid',
                placeItems: 'center',
                color: 'warning.main',
                bgcolor: alpha(theme.palette.warning.main, 0.12),
              }}
            >
              <CloudQueueRoundedIcon sx={{ fontSize: 21 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h3" sx={{ fontWeight: 750, fontSize: '0.95rem', lineHeight: 1.3 }}>
                {t('dashboard.blossom.title')}
              </Typography>
              <Typography noWrap sx={{ color: 'text.secondary', fontSize: '0.76rem', lineHeight: 1.3 }}>
                {blossom.name} · {blossom.storage.toUpperCase()}
              </Typography>
            </Box>
          </Stack>
          <StatusChip probe={probe} />
        </Stack>

        <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem', lineHeight: 1.55, mt: 1.4 }}>
          {t('dashboard.blossom.description')}
        </Typography>

        <Box sx={{ mt: 1.5 }}>
          <CopyableUrl url={blossom.url} onToast={onToast} />
        </Box>

        {blossom.storageError ? (
          <Alert severity="warning" sx={{ mt: 1.5, borderRadius: 2.5, fontSize: '0.78rem' }}>
            {blossom.storageError}
          </Alert>
        ) : null}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
            gap: 1,
            mt: 1.75,
          }}
        >
          {[
            {
              label: t('dashboard.blossom.blobs'),
              value: `${compactNumber(blossom.blobs, locale)}${blossom.truncated ? '+' : ''}`,
            },
            { label: t('dashboard.blossom.totalSize'), value: formatBytes(blossom.bytes, locale) },
            {
              label: t('dashboard.blossom.lastUpload'),
              value: blossom.lastUploadAt ? relativeTime(blossom.lastUploadAt, locale) : '—',
            },
            {
              label: t('dashboard.blossom.access'),
              value: blossom.restricted
                ? t('dashboard.blossom.accessAdmin')
                : t('dashboard.blossom.accessPublic'),
            },
          ].map((item) => (
            <Box key={item.label}>
              <Typography sx={{ fontSize: '0.66rem', color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {item.label}
              </Typography>
              <Typography sx={{ fontWeight: 700, fontSize: '0.92rem', fontVariantNumeric: 'tabular-nums' }}>
                {item.value}
              </Typography>
            </Box>
          ))}
        </Box>

        <ProbeLine probe={probe} />
      </CardContent>
    </Card>
  );
}

function TopTagsCard({ trending }: { trending: TrendingTag[] }) {
  const { locale, t } = useLocalization();
  const maxTag = Math.max(1, ...trending.map((item) => item.count));
  return (
    <Card variant="outlined" sx={{ bgcolor: 'background.paper' }}>
      <CardContent>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.2 }}>
          <TagRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('dashboard.tags.title')}
          </Typography>
        </Stack>
        {trending.length === 0 ? (
          <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>
            {t('dashboard.tags.empty')}
          </Typography>
        ) : (
          <Stack spacing={1.1}>
            {trending.map((item) => (
              <Box key={item.tag}>
                <Stack direction="row" justifyContent="space-between" spacing={1} sx={{ mb: 0.4 }}>
                  <Link
                    to={`/jelajah?tag=${encodeURIComponent(item.tag)}`}
                    sx={{
                      color: 'primary.main',
                      fontSize: '0.8rem',
                      fontWeight: 650,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    #{item.tag}
                  </Link>
                  <Typography component="span" sx={{ fontSize: '0.74rem', color: 'text.secondary', flexShrink: 0 }}>
                    {formatNumber(item.count, locale)}
                  </Typography>
                </Stack>
                <Box
                  sx={{
                    height: 6,
                    borderRadius: 99,
                    bgcolor: (theme) => alpha(theme.palette.text.primary, 0.07),
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      width: `${(item.count / maxTag) * 100}%`,
                      height: '100%',
                      borderRadius: 99,
                      bgcolor: 'primary.main',
                    }}
                  />
                </Box>
              </Box>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function RecentMediaCard({ blossom }: { blossom: DashboardResponse['blossom'] }) {
  const theme = useTheme();
  const { locale, t } = useLocalization();
  return (
    <Card variant="outlined" sx={{ bgcolor: 'background.paper' }}>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.2 }}>
          <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('dashboard.media.title')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {blossom.storage.toUpperCase()}
          </Typography>
        </Stack>
        {blossom.recent.length === 0 ? (
          <Typography sx={{ color: 'text.secondary', fontSize: '0.8rem' }}>
            {t('dashboard.media.empty')}
          </Typography>
        ) : (
          <Stack spacing={1.1}>
            {blossom.recent.map((item) => (
              <Stack key={item.key} direction="row" spacing={1} alignItems="center">
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 2,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    color: 'warning.main',
                    bgcolor: alpha(theme.palette.warning.main, 0.12),
                  }}
                >
                  <ImageOutlinedIcon sx={{ fontSize: 18 }} />
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <MuiLink
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    underline="hover"
                    sx={{
                      display: 'block',
                      color: 'text.primary',
                      fontSize: '0.76rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.key}
                  </MuiLink>
                  <Typography sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
                    {formatBytes(item.size, locale)} · {relativeTime(item.uploadedAt, locale)}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <Box sx={{ px: { xs: 2, sm: 3 }, py: 3, maxWidth: 1700, mx: 'auto' }}>
      <Grid container spacing={2}>
        {Array.from({ length: 4 }, (_, index) => (
          <Grid key={index} size={{ xs: 12, sm: 6, lg: 3 }}>
            <Skeleton variant="rounded" height={164} />
          </Grid>
        ))}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Skeleton variant="rounded" height={340} />
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Skeleton variant="rounded" height={340} />
        </Grid>
      </Grid>
    </Box>
  );
}

export function DashboardView({ onToast }: Props) {
  const theme = useTheme();
  const { locale, t } = useLocalization();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [relayProbe, setRelayProbe] = useState<ProbeResult>(CHECKING_PROBE);
  const [blossomProbe, setBlossomProbe] = useState<ProbeResult>(CHECKING_PROBE);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    document.title = t('dashboard.pageTitle');
  }, [t]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const runProbes = useCallback(async (next: DashboardResponse) => {
    setRelayProbe({ ...CHECKING_PROBE });
    setBlossomProbe({ ...CHECKING_PROBE });
    const [relay, blossom] = await Promise.all([
      probeRelay(next.relay.url),
      probeBlossom(next.blossom.url),
    ]);
    if (!aliveRef.current) return;
    setRelayProbe(relay);
    setBlossomProbe(blossom);
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (busyRef.current) return;
      busyRef.current = true;
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const next = await fetchDashboard();
        if (!aliveRef.current) return;
        setData(next);
        setError(null);
        setUpdatedAt(Date.now());
        void runProbes(next);
      } catch (err) {
        if (!aliveRef.current) return;
        setError({ message: err instanceof Error ? err.message : '' });
      } finally {
        busyRef.current = false;
        if (aliveRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [runProbes],
  );

  useEffect(() => {
    void load(false);
    const timer = window.setInterval(() => {
      void load(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const errorText = error ? error.message || t('dashboard.error.load') : '';
  const zone = timeZoneLabel(locale);

  const header = (
    <PageHeader
      title={t('dashboard.heading')}
      subtitle={t(updatedAt ? 'dashboard.subtitle.updated' : 'dashboard.subtitle', {
        time: updatedAt ? clockFormats[locale].format(updatedAt) : '',
        zone,
      })}
      right={
        <Button
          variant="outlined"
          size="small"
          disabled={refreshing || loading}
          startIcon={
            refreshing ? <CircularProgress size={14} /> : <RefreshRoundedIcon sx={{ fontSize: 17 }} />
          }
          onClick={() => {
            void load(true);
          }}
        >
          {t('dashboard.refresh')}
        </Button>
      }
    />
  );

  if (loading && !data) {
    return (
      <>
        {header}
        <DashboardSkeleton />
      </>
    );
  }

  if (!data) {
    return (
      <>
        {header}
        <ErrorState
          message={errorText || t('dashboard.error.load')}
          onRetry={() => {
            void load(false);
          }}
        />
      </>
    );
  }

  const noteTrend = weeklyTrend(data.daily, (point) => point.notes);
  const eventTrend = weeklyTrend(data.daily, (point) => point.events);
  const mediaTrend = weeklyTrend(data.daily, (point) => point.media);
  const likeTrend = weeklyTrend(data.daily, (point) => point.likes);
  const activityTrend = weeklyTrend(data.daily, (point) => point.events);
  const totalEvents14 = data.daily.reduce((sum, point) => sum + point.events, 0);
  const maxDaily = Math.max(1, ...data.daily.map((point) => point.notes + point.replies + point.likes));
  const maxKind = Math.max(1, ...data.kinds.map((item) => item.count));

  const notesColor = theme.palette.primary.main;
  const repliesColor = theme.palette.warning.main;
  const likesColor = theme.palette.error.main;

  return (
    <>
      {header}
      <Box sx={{ px: { xs: 2, sm: 3 }, py: { xs: 2.25, sm: 3 }, maxWidth: 1700, mx: 'auto', width: '100%' }}>
        {error ? (
          <Alert
            severity="error"
            sx={{ mb: 2, borderRadius: 2.5, fontSize: '0.82rem' }}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  void load(true);
                }}
              >
                {t('dashboard.retry')}
              </Button>
            }
          >
            {errorText}
          </Alert>
        ) : null}

        <Typography component="h2" variant="h6" sx={{ mb: 1.5, fontWeight: 700, fontSize: '1rem' }}>
          {t('dashboard.overview')}
        </Typography>
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title={t('dashboard.stats.notes')}
              value={compactNumber(data.stats.notes, locale)}
              caption={t('dashboard.stats.notesCaption', {
                notes: formatNumber(data.stats.notes, locale),
                replies: formatNumber(data.stats.replies, locale),
              })}
              icon={<ArticleOutlinedIcon />}
              color={notesColor}
              spark={data.daily.map((point) => point.notes)}
              trend={noteTrend}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title={t('dashboard.stats.events')}
              value={compactNumber(data.stats.events, locale)}
              caption={t('dashboard.stats.eventsCaption', {
                events: formatNumber(data.stats.events, locale),
                authors: formatNumber(data.stats.authors, locale),
              })}
              icon={<HubRoundedIcon />}
              color={theme.palette.info.main}
              spark={data.daily.map((point) => point.events)}
              trend={eventTrend}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title={t('dashboard.stats.media')}
              value={compactNumber(data.blossom.blobs, locale)}
              caption={t('dashboard.stats.mediaCaption', {
                size: formatBytes(data.blossom.bytes, locale),
                storage: data.blossom.storage.toUpperCase(),
                partial: data.blossom.truncated ? t('dashboard.stats.mediaPartial') : '',
              })}
              icon={<ImageOutlinedIcon />}
              color={theme.palette.warning.main}
              spark={data.daily.map((point) => point.media)}
              trend={mediaTrend}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <StatCard
              title={t('dashboard.stats.likes')}
              value={compactNumber(data.stats.likes, locale)}
              caption={t('dashboard.stats.likesCaption', {
                likes: formatNumber(data.stats.likes, locale),
              })}
              icon={<FavoriteBorderRoundedIcon />}
              color={theme.palette.error.main}
              spark={data.daily.map((point) => point.likes)}
              trend={likeTrend}
            />
          </Grid>
        </Grid>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper' }}>
              <CardContent>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ xs: 'flex-start', sm: 'center' }}
                  spacing={1}
                >
                  <Box>
                    <Typography component="h2" variant="subtitle2" sx={{ color: 'text.secondary', fontWeight: 650 }}>
                      {t('dashboard.activity.title')}
                    </Typography>
                    <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.3 }}>
                      <Typography variant="h4" component="p" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {formatNumber(totalEvents14, locale)}
                      </Typography>
                      <TrendChip delta={activityTrend.delta} />
                    </Stack>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {t('dashboard.activity.caption', { zone })}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                    {[
                      { label: t('dashboard.activity.notes'), color: notesColor },
                      { label: t('dashboard.activity.replies'), color: repliesColor },
                      { label: t('dashboard.activity.likes'), color: likesColor },
                    ].map((item) => (
                      <Stack key={item.label} direction="row" spacing={0.55} alignItems="center">
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color }} />
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {item.label}
                        </Typography>
                      </Stack>
                    ))}
                  </Stack>
                </Stack>

                <Box
                  role="img"
                  aria-label={t('dashboard.activity.aria', { total: formatNumber(totalEvents14, locale) })}
                  sx={{ display: 'flex', alignItems: 'stretch', gap: { xs: 0.5, sm: 1 }, height: 220, pt: 2 }}
                >
                  {data.daily.map((point) => {
                    const total = point.notes + point.replies + point.likes;
                    const heightPct = total === 0 ? 0 : (total / maxDaily) * 100;
                    const tooltip = t('dashboard.activity.tooltip', {
                      date: dayLabel(point.date, locale),
                      notes: formatNumber(point.notes, locale),
                      replies: formatNumber(point.replies, locale),
                      likes: formatNumber(point.likes, locale),
                      media: formatNumber(point.media, locale),
                    });
                    return (
                      <Tooltip key={point.date} title={tooltip} placement="top" arrow>
                        <Box
                          sx={{
                            flex: 1,
                            minWidth: 0,
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'flex-end',
                            alignItems: 'center',
                          }}
                        >
                          <Box
                            sx={{
                              width: '100%',
                              maxWidth: 26,
                              height: `${Math.max(heightPct, total === 0 ? 1.5 : 2)}%`,
                              display: 'flex',
                              flexDirection: 'column-reverse',
                              gap: '1px',
                              borderRadius: '4px 4px 0 0',
                              overflow: 'hidden',
                              bgcolor: total === 0 ? alpha(theme.palette.text.primary, 0.08) : 'transparent',
                            }}
                          >
                            {point.notes > 0 && <Box sx={{ flex: point.notes, bgcolor: notesColor }} />}
                            {point.replies > 0 && <Box sx={{ flex: point.replies, bgcolor: repliesColor }} />}
                            {point.likes > 0 && <Box sx={{ flex: point.likes, bgcolor: likesColor }} />}
                          </Box>
                        </Box>
                      </Tooltip>
                    );
                  })}
                </Box>
                <Box sx={{ display: 'flex', gap: { xs: 0.5, sm: 1 }, mt: 0.75 }}>
                  {data.daily.map((point, index) => (
                    <Box key={point.date} sx={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
                      <Typography
                        component="span"
                        sx={{ fontSize: '0.62rem', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
                      >
                        {index % 2 === 0 || index === data.daily.length - 1 ? Number(point.date.slice(8)) : ''}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, lg: 5 }}>
            <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper' }}>
              <CardContent>
                <Typography component="h2" variant="subtitle2" sx={{ color: 'text.secondary', fontWeight: 650 }}>
                  {t('dashboard.kinds.title')}
                </Typography>
                <Typography variant="h4" component="p" sx={{ fontWeight: 700, mt: 0.3, fontVariantNumeric: 'tabular-nums' }}>
                  {formatNumber(data.stats.events, locale)}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t('dashboard.kinds.caption')}
                </Typography>
                <Stack spacing={1.4} sx={{ mt: 2 }}>
                  {data.kinds.length === 0 ? (
                    <Typography sx={{ color: 'text.secondary', fontSize: '0.82rem' }}>
                      {t('dashboard.kinds.empty')}
                    </Typography>
                  ) : (
                    data.kinds.map((item) => (
                      <Box key={item.kind}>
                        <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1}>
                          <Typography sx={{ fontSize: '0.82rem', fontWeight: 650 }}>
                            {eventKindLabel(item.kind, t)}
                          </Typography>
                          <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                            {formatNumber(item.count, locale)} ·{' '}
                            {Math.round((item.count / Math.max(1, data.stats.events)) * 100)}%
                          </Typography>
                        </Stack>
                        <Box
                          sx={{
                            mt: 0.55,
                            height: 8,
                            borderRadius: 99,
                            bgcolor: alpha(theme.palette.text.primary, 0.07),
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              width: `${(item.count / maxKind) * 100}%`,
                              height: '100%',
                              borderRadius: 99,
                              bgcolor:
                                item.kind === 1
                                  ? theme.palette.primary.main
                                  : item.kind === 7
                                    ? theme.palette.error.main
                                    : item.kind === 0
                                      ? theme.palette.info.main
                                      : theme.palette.warning.main,
                            }}
                          />
                        </Box>
                      </Box>
                    ))
                  )}
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Typography component="h2" variant="h6" sx={{ mb: 1.5, fontWeight: 700, fontSize: '1rem' }}>
          {t('dashboard.services.title')}
        </Typography>
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, lg: 6 }}>
            <RelayStatusCard relay={data.relay} probe={relayProbe} onToast={onToast} />
          </Grid>
          <Grid size={{ xs: 12, lg: 6 }}>
            <BlossomStatusCard blossom={data.blossom} probe={blossomProbe} onToast={onToast} />
          </Grid>
        </Grid>

        <Typography component="h2" variant="h6" sx={{ mb: 1.5, fontWeight: 700, fontSize: '1rem' }}>
          {t('dashboard.details.title')}
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Card variant="outlined" sx={{ bgcolor: 'background.paper' }}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {t('dashboard.recent.title')}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('dashboard.recent.count', { count: formatNumber(data.recentEvents.length, locale) })}
                  </Typography>
                </Stack>
                {data.recentEvents.length === 0 ? (
                  <Typography sx={{ color: 'text.secondary', fontSize: '0.82rem' }}>
                    {t('dashboard.recent.empty')}
                  </Typography>
                ) : (
                  <TableContainer sx={{ mx: -1, width: 'auto', maxWidth: 'calc(100% + 16px)' }}>
                    <Table size="small" aria-label={t('dashboard.recent.tableAria')}>
                      <TableHead>
                        <TableRow>
                          <TableCell>{t('dashboard.recent.colEvent')}</TableCell>
                          <TableCell>{t('dashboard.recent.colKind')}</TableCell>
                          <TableCell>{t('dashboard.recent.colTime')}</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {data.recentEvents.map((event) => (
                          <TableRow key={event.id} hover>
                            <TableCell sx={{ maxWidth: { xs: 150, sm: 340, lg: 460 } }}>
                              {event.kind === 1 ? (
                                <Link
                                  to={`/catatan/${event.id}`}
                                  sx={{
                                    display: 'block',
                                    color: 'text.primary',
                                    fontSize: '0.8rem',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    '&:hover': { color: 'primary.main' },
                                  }}
                                >
                                  {eventSummary(event, t)}
                                </Link>
                              ) : (
                                <Typography noWrap sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>
                                  {eventSummary(event, t)}
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell>
                              <Chip
                                size="small"
                                variant="outlined"
                                label={eventKindLabel(event.kind, t)}
                                sx={{ height: 22, fontSize: '0.68rem' }}
                              />
                            </TableCell>
                            <TableCell>
                              <Tooltip title={fullDate(event.createdAt, locale)}>
                                <Typography
                                  component="span"
                                  sx={{ fontSize: '0.76rem', color: 'text.secondary', whiteSpace: 'nowrap' }}
                                >
                                  {relativeTime(event.createdAt, locale)}
                                </Typography>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, lg: 4 }}>
            <Stack spacing={2}>
              <TopTagsCard trending={data.trending} />
              <RecentMediaCard blossom={data.blossom} />
            </Stack>
          </Grid>
        </Grid>
      </Box>
    </>
  );
}
