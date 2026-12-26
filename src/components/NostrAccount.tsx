import { useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import VpnKeyOutlinedIcon from '@mui/icons-material/VpnKeyOutlined';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import { useNostr } from '../lib/nostrClient';
import { useLocalization } from '../localization/LocalizationContext';

function shortNpub(npub: string): string {
  return npub.length > 18 ? `${npub.slice(0, 12)}…${npub.slice(-6)}` : npub;
}

export function NostrAccount({ compact = false }: { compact?: boolean }) {
  const theme = useTheme();
  const { t } = useLocalization();
  const { identity, loginWithNsec, loginWithExtension, logout } = useNostr();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setSecret('');
    setError('');
  };

  const submitNsec = async (event: FormEvent) => {
    event.preventDefault();
    if (!secret.trim()) {
      setError(t('nostr.error.secretRequired'));
      return;
    }
    setBusy(true);
    setError('');
    const message = await loginWithNsec(secret);
    setBusy(false);
    if (message) setError(message);
    else close();
  };

  const useExtension = async () => {
    setBusy(true);
    setError('');
    const message = await loginWithExtension();
    setBusy(false);
    if (message) setError(message);
    else close();
  };

  return (
    <>
      {compact ? (
        <Tooltip
          title={
            identity
              ? t('nostr.account.tooltip', { npub: shortNpub(identity.npub) })
              : t('nostr.login')
          }
        >
          <IconButton
            size="small"
            aria-label={identity ? t('nostr.account.aria') : t('nostr.login')}
            onClick={() => setOpen(true)}
            sx={{
              color: identity ? 'primary.main' : 'text.secondary',
              '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
            }}
          >
            <VpnKeyOutlinedIcon sx={{ fontSize: 21 }} />
          </IconButton>
        </Tooltip>
      ) : identity ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Box
            component="button"
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t('nostr.account.viewAria')}
            sx={{
              flex: 1,
              minWidth: 0,
              px: 1.2,
              py: 0.9,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
              bgcolor: 'transparent',
              cursor: 'pointer',
              fontFamily: 'inherit',
              textAlign: 'left',
              color: 'text.primary',
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Typography noWrap sx={{ fontSize: '0.82rem', fontWeight: 650, color: 'primary.main' }}>
              {shortNpub(identity.npub)}
            </Typography>
            <Typography sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
              {identity.mode === 'nsec' ? t('nostr.account.keyLocal') : t('nostr.account.extensionMode')}
            </Typography>
          </Box>
          <Tooltip title={t('nostr.account.logoutTooltip')}>
            <IconButton size="small" aria-label={t('nostr.account.logoutAria')} onClick={logout} sx={{ color: 'text.secondary' }}>
              <LogoutRoundedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Box>
      ) : (
        <Button
          fullWidth
          variant="outlined"
          size="small"
          startIcon={<VpnKeyOutlinedIcon sx={{ fontSize: 17 }} />}
          onClick={() => setOpen(true)}
          sx={{ justifyContent: 'flex-start', py: 0.9, fontSize: '0.82rem' }}
        >
          {t('nostr.login')}
        </Button>
      )}

      <Dialog open={open} onClose={close} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontFamily: '"Newsreader Variable", Georgia, serif', fontSize: 22 }}>
          {identity ? t('nostr.account.title') : t('nostr.login.title')}
        </DialogTitle>
        <DialogContent>
          {identity ? (
            <Box sx={{ pt: 0.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Typography sx={{ fontSize: '0.82rem', color: 'text.secondary' }}>{t('nostr.account.pubkeyLabel')}</Typography>
              <Box
                component="code"
                sx={{
                  display: 'block',
                  p: 1.2,
                  borderRadius: 2,
                  bgcolor: 'action.hover',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: '0.76rem',
                  wordBreak: 'break-all',
                }}
              >
                {identity.npub}
              </Box>
              <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary', lineHeight: 1.55 }}>
                {identity.mode === 'nsec'
                  ? t('nostr.account.nsecDescription')
                  : t('nostr.account.extensionDescription')}
              </Typography>
              <Box>
                <Button
                  variant="outlined"
                  color="inherit"
                  size="small"
                  startIcon={<LogoutRoundedIcon sx={{ fontSize: 17 }} />}
                  onClick={() => {
                    logout();
                    close();
                  }}
                >
                  {t('nostr.account.logout')}
                </Button>
              </Box>
            </Box>
          ) : (
            <Box component="form" onSubmit={submitNsec} sx={{ pt: 0.5, display: 'flex', flexDirection: 'column', gap: 1.6 }}>
              {error && <Alert severity="error" sx={{ fontSize: '0.8rem' }}>{error}</Alert>}
              <TextField
                label={t('nostr.field.secretLabel')}
                type="password"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                placeholder="nsec1…"
                autoComplete="off"
                autoFocus
                fullWidth
                size="small"
                helperText={t('nostr.field.secretHelper')}
                FormHelperTextProps={{ sx: { fontSize: '0.7rem' } }}
              />
              <Button type="submit" variant="contained" disabled={busy}>
                {t('nostr.action.loginNsec')}
              </Button>
              <Button variant="outlined" disabled={busy} onClick={() => { void useExtension(); }}>
                {t('nostr.action.loginExtension')}
              </Button>
              <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary', lineHeight: 1.5 }}>
                {t('nostr.note.adminOnly')}
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button size="small" color="inherit" onClick={close} sx={{ color: 'text.secondary' }}>
            {t('nostr.action.close')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
