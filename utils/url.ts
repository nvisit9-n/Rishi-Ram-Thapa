/**
 * Validates and normalizes external web URLs so only http:// or https:// destinations
 * can be rendered as clickable anchors. Rejects javascript:, data:, vbscript:, etc.
 */
export function getSafeExternalUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';

  // Reject explicit non-http(s) schemes (e.g. javascript:, data:, vbscript:, mailto:, tel:)
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return '';
    }
  }

  // Reject protocol-relative or whitespace/control-char obfuscated strings
  if (trimmed.startsWith('//') || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return '';
  }

  const candidate =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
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

