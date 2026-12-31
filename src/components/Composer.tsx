import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import TitleRoundedIcon from '@mui/icons-material/TitleRounded';
import FormatBoldRoundedIcon from '@mui/icons-material/FormatBoldRounded';
import FormatItalicRoundedIcon from '@mui/icons-material/FormatItalicRounded';
import StrikethroughSIcon from '@mui/icons-material/StrikethroughS';
import FormatQuoteRoundedIcon from '@mui/icons-material/FormatQuoteRounded';
import CodeRoundedIcon from '@mui/icons-material/CodeRounded';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import FormatListNumberedRoundedIcon from '@mui/icons-material/FormatListNumberedRounded';
import FormatListBulletedRoundedIcon from '@mui/icons-material/FormatListBulletedRounded';
import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded';
import AlternateEmailRoundedIcon from '@mui/icons-material/AlternateEmailRounded';
import TableChartRoundedIcon from '@mui/icons-material/TableChartRounded';
import HorizontalRuleRoundedIcon from '@mui/icons-material/HorizontalRuleRounded';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { MAX_IMAGES, MAX_MEDIA_BYTES, MAX_NOTE_LENGTH, type Note, type NoteImage } from '../shared/types';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { uploadBlob } from '../lib/api';
import { shortNpub } from '../lib/nostrData';
import { useNostr } from '../lib/nostrClient';
import { useLocalization } from '../localization/LocalizationContext';
import type { Locale } from '../localization/types';
import { InitialAvatar } from './Avatar';
import { MarkdownBody } from './MarkdownBody';

interface Attachment {
  id: string;
  file: File;
  url: string;
}

interface Props {
  parent?: Note | null;
  authorName: string;
  onDone: (note: Note) => void;
  onCancelReply?: () => void;
  autoFocus?: boolean;
  focusSignal?: number;
  onToast?: (message: string) => void;
}

type EditorMode = 'edit' | 'preview';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const ACCEPTED = [...IMAGE_TYPES, 'video/mp4', '.mp4'].join(',');
const MP4_EXTENSION_RE = /\.mp4$/i;

function isSupportedMedia(file: File): boolean {
  return IMAGE_TYPES.includes(file.type) || file.type === 'video/mp4' || MP4_EXTENSION_RE.test(file.name);
}

const dayHeaderFormats: Record<Locale, Intl.DateTimeFormat> = {
  'id-ID': new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }),
  'en-US': new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'long' }),
};

function tableTemplate(header: string, cell: string): string {
  return `| ${header} | ${header} |\n| --- | --- |\n| ${cell} | ${cell} |`;
}

function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Tooltip title={label} enterDelay={450}>
      <span>
        <IconButton
          type="button"
          size="small"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          sx={{
            p: 0.72,
            borderRadius: 1.6,
            color: 'text.secondary',
            flexShrink: 0,
            '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.1) },
          }}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function ToolDivider() {
  return <Box aria-hidden="true" sx={{ width: '1px', height: 19, bgcolor: 'divider', mx: 0.45, flexShrink: 0 }} />;
}

export function Composer({ parent, authorName, onDone, onCancelReply, autoFocus, focusSignal = 0, onToast }: Props) {
  const theme = useTheme();
  const { t, locale } = useLocalization();
  const nostr = useNostr();
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<EditorMode>('edit');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachmentsRef = useRef<Attachment[]>([]);
  const isReply = Boolean(parent);

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  // Bebaskan object URL saat komponen dilepas.
  useEffect(
    () => () => {
      for (const attachment of attachmentsRef.current) URL.revokeObjectURL(attachment.url);
    },
    [],
  );

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.max(isReply ? 104 : 168, Math.min(node.scrollHeight, 420))}px`;
  }, [body, mode, isReply]);

  useEffect(() => {
    if (!autoFocus && focusSignal === 0) return;
    setMode('edit');
    const timer = window.setTimeout(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus({ preventScroll: true });
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [autoFocus, focusSignal]);

  const remaining = MAX_NOTE_LENGTH - body.length;
  const tooLong = remaining < 0;
  const canSubmit = !submitting && !tooLong && (body.trim().length > 0 || attachments.length > 0);

  /* ------------------------------ Media ------------------------------ */

  const addFiles = (incoming: File[]) => {
    setError('');
    const room = MAX_IMAGES - attachments.length;
    if (room <= 0) {
      setError(t('composer.error.maxImages', { max: MAX_IMAGES }));
      return;
    }
    const accepted: Attachment[] = [];
    for (const file of incoming.slice(0, room)) {
      if (!isSupportedMedia(file)) {
        setError(t('composer.error.format'));
        continue;
      }
      if (file.size > MAX_MEDIA_BYTES) {
        setError(t('composer.error.size'));
        continue;
      }
      if (file.size === 0) continue;
      accepted.push({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) });
    }
    if (incoming.length > room) {
      setError(
        t(room === 1 ? 'composer.error.room.one' : 'composer.error.room.other', { room }),
      );
    }
    if (accepted.length) setAttachments((current) => [...current, ...accepted]);
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files).filter(isSupportedMedia);
    if (files.length) {
      event.preventDefault();
      addFiles(files);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files).filter(isSupportedMedia));
  };

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const target = current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((item) => item.id !== id);
    });
  };

  /* --------------------------- Perkakas editor -------------------------- */

  const focusSelection = (start: number, end: number) => {
    window.requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus({ preventScroll: true });
      node.setSelectionRange(start, end);
    });
  };

  const replaceRange = (start: number, end: number, text: string, selStart: number, selEnd: number) => {
    setBody(body.slice(0, start) + text + body.slice(end));
    focusSelection(selStart, selEnd);
  };

  const currentRange = (): [number, number] => {
    const node = textareaRef.current;
    if (!node) return [body.length, body.length];
    return [node.selectionStart ?? body.length, node.selectionEnd ?? body.length];
  };

  const wrapSelection = (before: string, after: string, placeholder: string) => {
    const [start, end] = currentRange();
    const selected = body.slice(start, end);
    // Jika seleksi sudah termasuk pembungkusnya, lepaskan (toggle).
    if (
      selected.length >= before.length + after.length &&
      selected.startsWith(before) &&
      selected.endsWith(after)
    ) {
      const inner = selected.slice(before.length, selected.length - after.length);
      replaceRange(start, end, inner, start, start + inner.length);
      return;
    }
    const content = selected || placeholder;
    const next = before + content + after;
    replaceRange(start, end, next, start + before.length, start + before.length + content.length);
  };

  const toggleLines = (
    detect: RegExp,
    add: (line: string, index: number) => string,
    remove: RegExp,
  ) => {
    const [selStart, selEnd] = currentRange();
    const startLine = selStart === 0 ? 0 : body.lastIndexOf('\n', selStart - 1) + 1;
    const effectiveEnd = selEnd > selStart && body[selEnd - 1] === '\n' ? selEnd - 1 : selEnd;
    const nextBreak = body.indexOf('\n', effectiveEnd);
    const endLine = nextBreak === -1 ? body.length : nextBreak;
    const lines = body.slice(startLine, endLine).split('\n');
    const nonEmpty = lines.filter((line) => line.trim().length > 0);
    const allFormatted = nonEmpty.length > 0 && nonEmpty.every((line) => detect.test(line));

    let itemIndex = 0;
    const updated = lines.map((line) => {
      if (!line.trim()) return allFormatted ? line : add('', itemIndex);
      const currentIndex = itemIndex;
      if (line.trim()) itemIndex += 1;
      if (allFormatted) return line.replace(remove, '');
      if (detect.test(line)) return line;
      return add(line, currentIndex);
    });
    const nextBlock = updated.join('\n');
    replaceRange(startLine, endLine, nextBlock, startLine, startLine + nextBlock.length);
  };

  const insertBlock = (text: string, selectText?: string, selectFromEnd?: boolean, cursorOffset?: number) => {
    const [start, end] = currentRange();
    const before = body.slice(0, start);
    const after = body.slice(end);
    const lead = before.length === 0 || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const trail = after.length === 0 || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    const inserted = lead + text + trail;
    let selStart = start + lead.length + (cursorOffset ?? text.length);
    let selEnd = selStart;
    if (selectText) {
      if (selectFromEnd) {
        selStart = start + lead.length + text.lastIndexOf(selectText);
        selEnd = selStart + selectText.length;
      } else {
        selStart = start + lead.length + text.indexOf(selectText);
        selEnd = selStart + selectText.length;
      }
    }
    replaceRange(start, end, inserted, selStart, selEnd);
  };

  const applyHeading = () =>
    toggleLines(
      /^#{1,6}\s+/,
      (line) => `## ${line.replace(/^#{1,6}\s+/, '')}`,
      /^#{1,6}\s+/,
    );

  const applyQuote = () =>
    toggleLines(
      /^>\s?/,
      (line) => `> ${line}`,
      /^>\s?/,
    );

  const applyBulletList = () =>
    toggleLines(
      /^[-*+]\s+(?!\[[ xX]\]\s+)/,
      (line) => `- ${line}`,
      /^[-*+]\s+/,
    );

  const applyOrderedList = () =>
    toggleLines(
      /^\d+\.\s+/,
      (line, index) => `${index + 1}. ${line}`,
      /^\d+\.\s+/,
    );

  const applyTaskList = () =>
    toggleLines(
      /^[-*+]\s+\[[ xX]\]\s+/,
      (line) => `- [ ] ${line.replace(/^[-*+]\s+\[[ xX]\]\s+/, '')}`,
      /^[-*+]\s+\[[ xX]\]\s+/,
    );

  const applyInlineCode = () => {
    const [start, end] = currentRange();
    const selected = body.slice(start, end);
    if (selected.includes('\n')) {
      insertBlock(`\`\`\`\n${selected}\n\`\`\``);
      return;
    }
    wrapSelection('`', '`', t('composer.placeholder.code'));
  };

  const applyCodeBlock = () => {
    const [start, end] = currentRange();
    const selected = body.slice(start, end);
    if (selected) {
      insertBlock(`\`\`\`\n${selected}\n\`\`\``);
      return;
    }
    // Letakkan kursor di baris kosong di antara pagar kode.
    insertBlock('```\n\n```', undefined, false, 4);
  };

  const applyLink = () => {
    const [start, end] = currentRange();
    const selected = body.slice(start, end).trim();
    if (!selected) {
      const linkText = t('composer.placeholder.linkText');
      const snippet = `[${linkText}](https://)`;
      replaceRange(start, end, snippet, start + 1, start + 1 + linkText.length);
      return;
    }
    if (/^https?:\/\/\S+$/i.test(selected)) {
      const linkLabel = t('composer.placeholder.link');
      const snippet = `[${linkLabel}](${selected})`;
      replaceRange(start, end, snippet, start + 1, start + 1 + linkLabel.length);
      return;
    }
    const snippet = `[${selected}](https://)`;
    const urlStart = start + selected.length + 3;
    replaceRange(start, end, snippet, urlStart, urlStart + 'https://'.length);
  };

  const applyMention = () => {
    const [start, end] = currentRange();
    const selected = body.slice(start, end).trim().replace(/^@+/, '');
    const snippet = `@${selected}`;
    replaceRange(start, end, snippet, start + snippet.length, start + snippet.length);
  };

  const applyTable = () => {
    const header = t('composer.placeholder.tableHeader');
    insertBlock(tableTemplate(header, t('composer.placeholder.tableCell')), header, false);
  };

  const applyRule = () => insertBlock('---');

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key === 'Enter') {
      event.preventDefault();
      void submit();
      return;
    }
    if (!mod || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'b') {
      event.preventDefault();
      wrapSelection('**', '**', t('composer.placeholder.bold'));
    } else if (key === 'i') {
      event.preventDefault();
      wrapSelection('*', '*', t('composer.placeholder.italic'));
    } else if (key === 'k') {
      event.preventDefault();
      applyLink();
    }
  };

  /* ------------------------------ Kirim ------------------------------- */

  const reset = () => {
    for (const attachment of attachmentsRef.current) URL.revokeObjectURL(attachment.url);
    setAttachments([]);
    setBody('');
    setError('');
    setMode('edit');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const submit = async () => {
    if (!canSubmit) return;
    if (!nostr.identity) {
      setError(t('composer.error.login'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      // Media diunggah ke /blossom/upload dengan auth kind 24242, lalu jadi satu event kind 1.
      const uploaded: NoteImage[] = [];
      for (const item of attachments) {
        const bytes = new Uint8Array(await item.file.arrayBuffer());
        const hash = bytesToHex(sha256(bytes));
        const authorization = await nostr.signBlossomUpload(hash);
        uploaded.push(await uploadBlob(item.file, hash, authorization));
      }
      const images = uploaded.map((image) => ({ url: image.url, mime: image.mime, size: image.size }));
      const rootEventId = parent ? parent.rootId ?? parent.id : null;
      const result = await nostr.publishNote({
        body: body.trim(),
        images,
        replyEventId: parent?.id ?? null,
        rootEventId,
        parentPubkey: parent?.author.pubkey ?? null,
      });
      if (!result.ok || !result.event) {
        throw new Error(result.error || t('composer.error.publish'));
      }
      const event = result.event;
      const note: Note = {
        id: event.id,
        body: event.content,
        parentId: parent?.id ?? null,
        rootId: rootEventId,
        createdAt: event.created_at * 1000,
        updatedAt: event.created_at * 1000,
        likeCount: 0,
        replyCount: 0,
        bookmarkCount: 0,
        liked: false,
        bookmarked: false,
        images: images.map((image, index) => ({
          id: `${event.id}-${index}`,
          url: image.url,
          mime: image.mime,
          size: image.size,
        })),
        author: {
          name: authorName,
          handle: shortNpub(nostr.identity.pubkey),
          pubkey: nostr.identity.pubkey,
        },
      };
      reset();
      onDone(note);
      onToast?.(t('composer.toast.published'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('composer.error.publishRetry'));
    } finally {
      setSubmitting(false);
    }
  };

  const dateLabel = dayHeaderFormats[locale].format(new Date());

  const panelBorder = dragging ? 'primary.main' : 'divider';

  return (
    <Box
      component="section"
      aria-label={isReply ? t('composer.section.replyAria') : t('composer.section.newAria')}
      sx={{
        px: { xs: 2, sm: 2.5 },
        pt: isReply ? 1.5 : 1.35,
        pb: isReply ? 1.25 : 1.1,
        borderBottom: '1px solid',
        borderColor: 'divider',
        bgcolor: isReply ? alpha(theme.palette.primary.main, theme.palette.mode === 'light' ? 0.025 : 0.06) : 'background.paper',
      }}
    >
      {!isReply && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1.15, pl: 0.25 }}>
          <Typography
            sx={{
              fontFamily: '"Newsreader Variable", Georgia, serif',
              fontStyle: 'italic',
              fontSize: '0.93rem',
              color: 'text.secondary',
              letterSpacing: '-0.005em',
            }}
          >
            {dateLabel}
          </Typography>
          <Typography
            sx={{
              fontSize: '0.72rem',
              fontWeight: 650,
              color: 'text.secondary',
              letterSpacing: '0.02em',
              display: { xs: 'none', sm: 'block' },
            }}
          >
            {t('composer.tagline')}
          </Typography>
        </Box>
      )}

      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
        <InitialAvatar name={authorName} size={isReply ? 36 : 42} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {isReply && (
            <Typography sx={{ fontSize: '0.8rem', color: 'text.secondary', mb: 0.55 }}>
              {t('composer.replyingTo')}{' '}
              <Box component="span" sx={{ color: 'primary.main', fontWeight: 650 }}>@{parent?.author.handle}</Box>
              <Box component="span" sx={{ color: 'text.secondary' }}> {t('composer.markdownSupported')}</Box>
            </Typography>
          )}

          {/* Panel editor: tab Tulis/Pratinjau, toolbar GFM, area teks, lampiran. */}
          <Box
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes('Files')) {
                event.preventDefault();
                setDragging(true);
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={onDrop}
            sx={{
              border: '1px solid',
              borderColor: panelBorder,
              borderRadius: 3.2,
              overflow: 'hidden',
              bgcolor: alpha(theme.palette.text.primary, theme.palette.mode === 'light' ? 0.018 : 0.035),
              boxShadow: dragging ? `0 0 0 3px ${alpha(theme.palette.primary.main, 0.16)}` : 'none',
              transition: 'border-color .16s ease, box-shadow .16s ease',
            }}
          >
            <Box
              sx={{
                px: 1,
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: alpha(theme.palette.text.primary, theme.palette.mode === 'light' ? 0.025 : 0.045),
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Tabs
                  value={mode}
                  onChange={(_, value: EditorMode) => setMode(value)}
                  aria-label={t('composer.tabs.aria')}
                  sx={{
                    minHeight: 38,
                    flexShrink: 0,
                    '& .MuiTab-root': { minHeight: 38, minWidth: 64, px: 1.5, py: 0.7, fontSize: '0.79rem' },
                    '& .MuiTabs-indicator': { height: 2, borderRadius: 2 },
                  }}
                >
                  <Tab value="edit" label={t('composer.tabs.edit')} disableRipple />
                  <Tab value="preview" label={t('composer.tabs.preview')} disableRipple />
                </Tabs>
                <Typography
                  sx={{
                    display: { xs: 'none', sm: 'block' },
                    pr: 1,
                    fontSize: '0.68rem',
                    fontWeight: 650,
                    color: 'text.secondary',
                    letterSpacing: '0.01em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t('composer.markdownBadge')}
                </Typography>
              </Box>

              <Box
                role="toolbar"
                aria-label={t('composer.toolbar.aria')}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 0.1,
                  pb: 0.65,
                  mt: -0.2,
                }}
              >
                <ToolButton label={t('composer.tool.heading')} onClick={applyHeading} disabled={submitting}>
                  <TitleRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.bold')} onClick={() => wrapSelection('**', '**', t('composer.placeholder.bold'))} disabled={submitting}>
                  <FormatBoldRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.italic')} onClick={() => wrapSelection('*', '*', t('composer.placeholder.italic'))} disabled={submitting}>
                  <FormatItalicRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.strike')} onClick={() => wrapSelection('~~', '~~', t('composer.placeholder.strikethrough'))} disabled={submitting}>
                  <StrikethroughSIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolDivider />
                <ToolButton label={t('composer.tool.quote')} onClick={applyQuote} disabled={submitting}>
                  <FormatQuoteRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.inlineCode')} onClick={applyInlineCode} disabled={submitting}>
                  <CodeRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.codeBlock')} onClick={applyCodeBlock} disabled={submitting}>
                  <TerminalRoundedIcon sx={{ fontSize: 18 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.link')} onClick={applyLink} disabled={submitting}>
                  <LinkRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolDivider />
                <ToolButton label={t('composer.tool.orderedList')} onClick={applyOrderedList} disabled={submitting}>
                  <FormatListNumberedRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.bulletList')} onClick={applyBulletList} disabled={submitting}>
                  <FormatListBulletedRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.taskList')} onClick={applyTaskList} disabled={submitting}>
                  <ChecklistRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolDivider />
                <ToolButton label={t('composer.tool.mention')} onClick={applyMention} disabled={submitting}>
                  <AlternateEmailRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.table')} onClick={applyTable} disabled={submitting}>
                  <TableChartRoundedIcon sx={{ fontSize: 18 }} />
                </ToolButton>
                <ToolButton label={t('composer.tool.rule')} onClick={applyRule} disabled={submitting}>
                  <HorizontalRuleRoundedIcon sx={{ fontSize: 19 }} />
                </ToolButton>
              </Box>
            </Box>

            {mode === 'edit' ? (
              <Box
                component="textarea"
                ref={textareaRef}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                rows={isReply ? 4 : 6}
                maxLength={MAX_NOTE_LENGTH + 80}
                spellCheck
                placeholder={
                  isReply ? t('composer.editor.replyPlaceholder') : t('composer.editor.placeholder')
                }
                aria-label={isReply ? t('composer.editor.replyAria') : t('composer.editor.aria')}
                aria-invalid={tooLong}
                sx={{
                  display: 'block',
                  width: '100%',
                  resize: 'none',
                  border: 0,
                  outline: 'none',
                  bgcolor: 'transparent',
                  color: 'text.primary',
                  fontFamily: '"Plus Jakarta Sans Variable", system-ui, sans-serif',
                  fontSize: isReply ? 14.5 : 15.5,
                  fontWeight: 450,
                  lineHeight: 1.72,
                  letterSpacing: '-0.003em',
                  p: { xs: 1.6, sm: 2 },
                  m: 0,
                  minHeight: isReply ? 104 : 168,
                  maxHeight: 420,
                  overflowY: 'auto',
                  '&:focus-visible': { outline: 'none' },
                }}
              />
            ) : (
              <Box
                sx={{
                  p: { xs: 1.6, sm: 2 },
                  minHeight: isReply ? 104 : 168,
                  maxHeight: 420,
                  overflowY: 'auto',
                }}
              >
                {body.trim() ? (
                  <MarkdownBody body={body} size="md" />
                ) : (
                  <Typography
                    sx={{
                      fontFamily: '"Newsreader Variable", Georgia, serif',
                      fontStyle: 'italic',
                      color: 'text.secondary',
                      fontSize: '1rem',
                      lineHeight: 1.6,
                    }}
                  >
                    {t('composer.preview.empty')}
                  </Typography>
                )}
              </Box>
            )}

            {attachments.length > 0 && (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: attachments.length === 1 ? 'minmax(0, 300px)' : 'repeat(auto-fill, minmax(116px, 1fr))',
                  gap: 0.85,
                  px: { xs: 1.5, sm: 2 },
                  pb: 1.5,
                  pt: 0.2,
                }}
              >
                {attachments.map((attachment, index) => (
                  <Box
                    key={attachment.id}
                    sx={{
                      position: 'relative',
                      borderRadius: 2.2,
                      overflow: 'hidden',
                      aspectRatio: attachments.length === 1 ? '16 / 9' : '1 / 1',
                      bgcolor: 'action.hover',
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    {attachment.file.type === 'video/mp4' || MP4_EXTENSION_RE.test(attachment.file.name) ? (
                      <Box
                        component="video"
                        src={attachment.url}
                        controls
                        muted
                        playsInline
                        preload="metadata"
                        aria-label={t('composer.image.previewAlt', { index: index + 1 })}
                        sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', bgcolor: '#000' }}
                      />
                    ) : (
                      <Box
                        component="img"
                        src={attachment.url}
                        alt={t('composer.image.previewAlt', { index: index + 1 })}
                        sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    )}
                    <IconButton
                      size="small"
                      aria-label={t('composer.image.removeAria', { index: index + 1 })}
                      onClick={() => removeAttachment(attachment.id)}
                      sx={{
                        position: 'absolute',
                        top: 5,
                        right: 5,
                        p: 0.35,
                        bgcolor: 'rgba(8,12,20,.72)',
                        color: '#fff',
                        '&:hover': { bgcolor: 'rgba(8,12,20,.9)' },
                      }}
                    >
                      <CloseRoundedIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Box>

          {error && (
            <Typography role="alert" sx={{ mt: 1, color: 'error.main', fontSize: '0.8rem', fontWeight: 550 }}>
              {error}
            </Typography>
          )}

          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              mt: 1.05,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, ml: -0.75, minWidth: 0 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED}
                multiple
                hidden
                onChange={onFileChange}
              />
              <Tooltip
                title={t(
                  attachments.length === 1
                    ? 'composer.image.addTooltip.one'
                    : 'composer.image.addTooltip.other',
                  { count: attachments.length, max: MAX_IMAGES },
                )}
              >
                <span>
                  <IconButton
                    size="small"
                    aria-label={t('composer.image.addAria')}
                    disabled={attachments.length >= MAX_IMAGES || submitting}
                    onClick={() => fileInputRef.current?.click()}
                    sx={{
                      color: 'primary.main',
                      bgcolor: alpha(theme.palette.primary.main, 0.08),
                      '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.15) },
                    }}
                  >
                    <AddPhotoAlternateOutlinedIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                </span>
              </Tooltip>
              <Typography
                sx={{
                  display: { xs: 'none', sm: 'block' },
                  fontSize: '0.72rem',
                  color: 'text.secondary',
                  ml: 0.6,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {t('composer.image.hint')}
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
              {(body.length > 0 || attachments.length > 0 || isReply) && (
                <Tooltip
                  title={
                    tooLong
                      ? t(
                          -remaining === 1
                            ? 'composer.count.over.one'
                            : 'composer.count.over.other',
                          { count: -remaining },
                        )
                      : t(
                          remaining === 1
                            ? 'composer.count.remaining.one'
                            : 'composer.count.remaining.other',
                          { count: remaining },
                        )
                  }
                >
                  <Box sx={{ position: 'relative', display: 'inline-flex', alignItems: 'center', mr: 0.25 }}>
                    <CircularProgress
                      variant="determinate"
                      value={Math.min(100, (body.length / MAX_NOTE_LENGTH) * 100)}
                      size={23}
                      thickness={5}
                      aria-label={t('composer.count.aria', { count: body.length, max: MAX_NOTE_LENGTH })}
                      sx={{
                        color: tooLong ? 'error.main' : remaining <= 120 ? 'warning.main' : 'primary.main',
                        '& .MuiCircularProgress-circle': { strokeLinecap: 'round' },
                      }}
                    />
                    {tooLong && (
                      <Typography
                        component="span"
                        sx={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', fontSize: 8, fontWeight: 800, color: 'error.main' }}
                      >
                        {remaining}
                      </Typography>
                    )}
                  </Box>
                </Tooltip>
              )}
              {isReply && onCancelReply && (
                <Button size="small" color="inherit" onClick={onCancelReply} disabled={submitting} sx={{ minWidth: 0, px: 1.4, color: 'text.secondary' }}>
                  {t('composer.action.cancel')}
                </Button>
              )}
              <Button
                variant="contained"
                size="small"
                disabled={!canSubmit}
                onClick={() => { void submit(); }}
                startIcon={submitting ? <CircularProgress size={15} color="inherit" /> : undefined}
                endIcon={!submitting && !isReply ? <SendRoundedIcon sx={{ fontSize: 16 }} /> : undefined}
                sx={{
                  minWidth: isReply ? 82 : 94,
                  py: 0.85,
                  px: 2.2,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'text.disabled' },
                }}
              >
                {submitting ? t('composer.action.sending') : isReply ? t('composer.action.submitReply') : t('composer.action.submit')}
              </Button>
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
