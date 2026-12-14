export interface SafeExternalUrlOptions {
  requireHttps?: boolean;
}

/**
 * Validates and normalizes external web URLs so only safe HTTP(S) destinations
 * can be rendered as clickable anchors. Rejects javascript:, data:, file:, blob:,
 * protocol-relative URLs, control-character obfuscation, embedded credentials,
 * and arbitrary scheme-less filenames.
 */
export function getSafeExternalUrl(
  rawUrl?: string | null,
  options: SafeExternalUrlOptions = {}
): string {
  if (typeof rawUrl !== 'string') return '';

  // Reject any control characters (newlines, tabs, null bytes, etc.) anywhere in input
  if (/[\u0000-\u001F\u007F]/.test(rawUrl)) {
    return '';
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Reject protocol-relative or backslash-prefixed URLs
  if (trimmed.startsWith('//') || trimmed.startsWith('\\\\')) {
    return '';
  }

  // Require explicit http:// or https:// scheme (never blindly prepend https://)
  const schemeMatch = trimmed.match(/^(https?):\/\//i);
  if (!schemeMatch) {
    return '';
  }

  // Reject authority containing embedded credentials (@) or backslashes before path/query/hash
  const withoutScheme = trimmed.slice(schemeMatch[0].length);
  const authority = withoutScheme.split(/[/?#]/)[0] || '';
  if (!authority || authority.includes('@') || authority.includes('\\')) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isHttp = parsed.protocol === 'http:';

    if (options.requireHttps ? !isHttps : !isHttps && !isHttp) {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    if (
      !parsed.hostname ||
      !parsed.hostname.includes('.') ||
      parsed.hostname.startsWith('.') ||
      parsed.hostname.endsWith('.')
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Strictly validates external HTTPS resource URLs (rejects http:// and unsafe schemes).
 */
export function getSafeHttpsUrl(rawUrl?: string | null): string {
  return getSafeExternalUrl(rawUrl, { requireHttps: true });
}

/**
 * Validates an email address and builds a safe mailto: URI free of CR/LF header injection.
 */
export function getSafeMailtoUrl(email?: string | null, subject?: string): string {
  const rawEmail = (email || '').trim();
  if (/[\r\n\u0000-\u001F\u007F]/.test(rawEmail)) {
    return '#';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 180) {
    return '#';
  }
  const cleanSubject = (subject || '').replace(/[\r\n\u0000-\u001F\u007F]/g, '').trim().slice(0, 160);
  return cleanSubject
    ? `mailto:${rawEmail}?subject=${encodeURIComponent(cleanSubject)}`
    : `mailto:${rawEmail}`;
}

