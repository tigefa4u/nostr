import { useEffect, useMemo, useState } from 'react';
import { Box, Button, CircularProgress, Typography, alpha, useTheme } from '@mui/material';
import { CURRENCY_PREFERENCE, MAX_FX_CARDS } from '../lib/currency';
import { loadRates } from '../lib/rates';
import type { RatesResponse } from '../shared/types';
import { useLocalization } from '../localization/LocalizationContext';
import type { Locale } from '../localization/types';

interface Props {
  bases: string[];
}

type FxState =
  | { status: 'loading' }
  | { status: 'ready'; data: RatesResponse }
  | { status: 'error'; message: string | null };

const SANS = '"Plus Jakarta Sans Variable", system-ui, sans-serif';
const SERIF = '"Newsreader Variable", Georgia, serif';

interface FxFormatters {
  number: (digits: number) => Intl.NumberFormat;
  idr: (digits: number) => Intl.NumberFormat;
  date: Intl.DateTimeFormat;
}

function formatAmount(value: number, code: string, formatters: FxFormatters): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (code === 'IDR') {
    const digits = value >= 100 ? 0 : 2;
    return formatters.idr(digits).format(value);
  }
  const abs = Math.abs(value);
  let digits = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
  if (abs < 1) digits = Math.min(10, Math.max(digits, 4 - Math.floor(Math.log10(abs))));
  return `${code} ${formatters.number(digits).format(value)}`;
}

function formatRateDate(iso: string, formatter: Intl.DateTimeFormat): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return formatter.format(date);
}

function pickQuotes(base: string, rates: Record<string, number>): string[] {
  const available = Object.keys(rates);
  const preferred = CURRENCY_PREFERENCE.filter((code) => code !== base && available.includes(code));
  const rest = available.filter((code) => code !== base && !preferred.includes(code)).sort();
  return [...preferred, ...rest].slice(0, 8);
}

function useFxFormatters(locale: Locale): FxFormatters {
  return useMemo<FxFormatters>(() => {
    const numbers = new Map<number, Intl.NumberFormat>();
    const idrFormats = new Map<number, Intl.NumberFormat>();
    return {
      number: (digits) => {
        let formatter = numbers.get(digits);
        if (!formatter) {
          formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: digits });
          numbers.set(digits, formatter);
        }
        return formatter;
      },
      idr: (digits) => {
        let formatter = idrFormats.get(digits);
        if (!formatter) {
          formatter = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: 'IDR',
            currencyDisplay: 'narrowSymbol',
            maximumFractionDigits: digits,
          });
          idrFormats.set(digits, formatter);
        }
        return formatter;
      },
      date: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    };
  }, [locale]);
}

function FxCard({ base }: { base: string }) {
  const theme = useTheme();
  const { t, locale } = useLocalization();
  const formatters = useFxFormatters(locale);
  const [state, setState] = useState<FxState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    loadRates(base)
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [base, attempt]);

  const tint = theme.palette.mode === 'light' ? 0.035 : 0.085;
  const quotes = state.status === 'ready' ? pickQuotes(base, state.data.rates) : [];

  return (
    <Box
      component="section"
      aria-label={t('pages.fx.aria', { base })}
      sx={{
        mt: 1.4,
        px: { xs: 1.3, sm: 1.65 },
        py: 1.3,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: alpha(theme.palette.primary.main, tint),
        fontFamily: SANS,
        letterSpacing: 0,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
        <Box
          component="span"
          sx={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontSize: '0.76rem',
            fontWeight: 700,
            color: 'primary.main',
            bgcolor: alpha(theme.palette.primary.main, 0.12),
            border: '1px solid',
            borderColor: alpha(theme.palette.primary.main, 0.28),
            borderRadius: 1.2,
            px: 0.7,
            py: 0.18,
            lineHeight: 1.4,
          }}
        >
          ${base}
        </Box>
        <Typography
          component="span"
          sx={{ fontFamily: SANS, fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.045em', textTransform: 'uppercase', color: 'text.secondary' }}
        >
          {t('pages.fx.label')}
        </Typography>
        {state.status === 'ready' && (
          <Typography component="span" sx={{ fontFamily: SANS, fontSize: '0.7rem', color: 'text.secondary', ml: 'auto' }}>
            {t('pages.fx.updated', { date: formatRateDate(state.data.date, formatters.date) })}
            {state.data.stale ? t('pages.fx.stale') : ''}
          </Typography>
        )}
      </Box>

      {state.status === 'loading' && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, mt: 1 }}>
          <CircularProgress size={13} thickness={5} aria-label={t('pages.fx.loadingAria', { base })} />
          <Typography sx={{ fontFamily: SANS, fontSize: '0.78rem', color: 'text.secondary' }}>
            {t('pages.fx.loading', { base })}
          </Typography>
        </Box>
      )}

      {state.status === 'error' && (
        <Box sx={{ mt: 0.9 }}>
          <Typography role="alert" sx={{ fontFamily: SANS, fontSize: '0.78rem', color: 'text.secondary', lineHeight: 1.55 }}>
            {t('pages.fx.error', { base, message: state.message ?? t('pages.fx.defaultError') })}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setAttempt((value) => value + 1)}
            sx={{ mt: 0.7, minWidth: 0, px: 1.3, py: 0.35, fontFamily: SANS, fontSize: '0.72rem' }}
          >
            {t('pages.fx.retry')}
          </Button>
        </Box>
      )}

      {state.status === 'ready' && (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(138px, 1fr))',
              gap: 0.7,
              mt: 1.05,
            }}
          >
            {quotes.map((quote) => {
              const rate = state.data.rates[quote];
              return (
                <Box
                  key={quote}
                  sx={{
                    px: 1,
                    py: 0.8,
                    borderRadius: 2,
                    bgcolor: 'background.paper',
                    border: '1px solid',
                    borderColor: 'divider',
                    minWidth: 0,
                  }}
                >
                  <Typography sx={{ fontFamily: SANS, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.04em', color: 'text.secondary' }}>
                    1 {quote}
                  </Typography>
                  <Typography
                    sx={{
                      fontFamily: SERIF,
                      fontSize: '1.06rem',
                      fontWeight: 650,
                      lineHeight: 1.25,
                      mt: 0.15,
                      color: 'text.primary',
                      fontVariantNumeric: 'tabular-nums',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {formatAmount(1 / rate, base, formatters)}
                  </Typography>
                  <Typography sx={{ fontFamily: SANS, fontSize: '0.65rem', color: 'text.secondary', mt: 0.2, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
                    1 {base} = {formatAmount(rate, quote, formatters)}
                  </Typography>
                </Box>
              );
            })}
          </Box>
          <Typography sx={{ fontFamily: SANS, fontSize: '0.65rem', color: 'text.secondary', mt: 0.95, lineHeight: 1.5 }}>
            {t('pages.fx.source')}
          </Typography>
        </>
      )}
    </Box>
  );
}

/** Kartu kurs otomatis untuk setiap token `$XXX` unik di catatan (maksimal 3). */
export function FxRates({ bases }: Props) {
  if (bases.length === 0) return null;
  return (
    <Box className="fx-rates">
      {bases.slice(0, MAX_FX_CARDS).map((base) => (
        <FxCard key={base} base={base} />
      ))}
    </Box>
  );
}
