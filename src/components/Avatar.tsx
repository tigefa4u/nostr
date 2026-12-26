import Avatar from '@mui/material/Avatar';
import { alpha, useTheme } from '@mui/material/styles';

interface Props {
  name: string;
  size?: number;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Avatar huruf dengan latar kobalt lembut; tidak memuat berkas eksternal. */
export function InitialAvatar({ name, size = 42 }: Props) {
  const theme = useTheme();
  return (
    <Avatar
      aria-label={name}
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        fontWeight: 750,
        letterSpacing: '-0.03em',
        color: 'primary.main',
        bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'light' ? 0.1 : 0.18),
        border: `1px solid ${alpha(theme.palette.primary.main, 0.18)}`,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {initials(name)}
    </Avatar>
  );
}
