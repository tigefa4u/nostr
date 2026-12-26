import { useMemo, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Box from '@mui/material/Box';
import { Link } from '../lib/router';
import { remarkHashtags } from '../lib/remarkHashtags';
import { remarkNostr } from '../lib/remarkNostr';
import { remarkCurrency } from '../lib/remarkCurrency';
import { extractCurrencyBases } from '../lib/currency';
import { FxRates } from './FxRates';
import { useLocalization } from '../localization/LocalizationContext';

interface Props {
  body: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Renderer Markdown sesuai GitHub Flavored Markdown Spec (tabel, task list,
 * coret, autolink, blok kode, kutipan, heading). HTML mentah tidak dirender,
 * sehingga aman dari injeksi skrip.
 */
export function MarkdownBody({ body, size = 'md', className = '' }: Props) {
  const { t } = useLocalization();
  const currencyBases = useMemo(() => extractCurrencyBases(body), [body]);
  const components: Components = {
    a({ href, children }: ComponentPropsWithoutRef<'a'> & { children?: ReactNode }) {
      if (!href) return <span>{children}</span>;
      const currencyToken = href.match(/^#kurs-([A-Z]{3})$/);
      if (currencyToken) {
        return (
          <span className="fx-token" title={t('notes.markdown.currencyTitle', { code: currencyToken[1] })}>
            {children}
          </span>
        );
      }
      if (href.startsWith('/')) {
        return (
          <Link to={href} sx={{ fontFamily: 'inherit', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }}>
            {children}
          </Link>
        );
      }
      if (href.startsWith('nostr:')) {
        return (
          <a href={href} title={t('notes.markdown.nostrTitle')} className="md-nostr-link">
            {children}
          </a>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">
          {children}
        </a>
      );
    },
    table({ children }) {
      return (
        <div className="md-table-wrap">
          <table>{children}</table>
        </div>
      );
    },
    input({ type, checked, ...rest }) {
      if (type === 'checkbox') {
        return <input type="checkbox" checked={Boolean(checked)} disabled readOnly aria-label={t('notes.markdown.taskItem')} />;
      }
      return <input type={type} {...rest} />;
    },
    img({ src, alt }) {
      if (typeof src !== 'string' || !src) return null;
      return <img src={src} alt={alt ?? ''} loading="lazy" decoding="async" />;
    },
  };

  return (
    <Box className={`markdown-body md-${size}${className ? ` ${className}` : ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkHashtags as never, remarkCurrency as never, remarkNostr as never]}
        urlTransform={(url) => (url.startsWith('nostr:') ? url : defaultUrlTransform(url))}
        components={components}
        skipHtml
      >
        {body}
      </ReactMarkdown>
      {currencyBases.length > 0 && <FxRates bases={currencyBases} />}
    </Box>
  );
}
