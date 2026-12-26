import { useMemo } from 'react';
import { MarkdownBody } from './MarkdownBody';
import { LinkPreviewCard } from './LinkPreviewCard';
import { extractLinkPreviewUrl } from '../lib/linkPreview';

interface Props {
  body: string;
  size?: 'sm' | 'md' | 'lg';
}

/** Isi catatan dirender sebagai GitHub Flavored Markdown yang aman, plus pratinjau tautan pertama. */
export function NoteBody({ body, size = 'md' }: Props) {
  const previewUrl = useMemo(() => {
    const origin = typeof window === 'undefined' ? undefined : window.location.origin;
    return extractLinkPreviewUrl(body, origin);
  }, [body]);

  return (
    <>
      <MarkdownBody body={body} size={size} />
      {previewUrl ? <LinkPreviewCard url={previewUrl} /> : null}
    </>
  );
}
