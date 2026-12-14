import { StudyResource } from '../data/knowledgeDefaults';
import { sanitizeFileName } from './fileHelpers';
import { getSafeHttpsUrl } from './url';

export interface ResourceDownloadResult {
  ok: boolean;
  message?: string;
}

export interface SafeResourceHrefOptions {
  allowOfficeDocuments?: boolean;
}

export type ResourcePreviewKind =
  | 'pdf'
  | 'image'
  | 'text'
  | 'external'
  | 'syncing'
  | 'invalid';

const SAFE_RESOURCE_BASE64_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const LEGACY_OFFICE_BASE64_MIMES = new Set([
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const BASE64_PAYLOAD_RE =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/;

const WORD_DOC_UTF16LE = [
  0x57, 0x00, 0x6f, 0x00, 0x72, 0x00, 0x64, 0x00,
  0x44, 0x00, 0x6f, 0x00, 0x63, 0x00, 0x75, 0x00,
  0x6d, 0x00, 0x65, 0x00, 0x6e, 0x00, 0x74, 0x00,
];

function decodeBase64Bytes(base64: string, maxDecodedBytes?: number): Uint8Array | null {
  if (typeof atob !== 'function') return null;
  try {
    const slice =
      typeof maxDecodedBytes === 'number' && base64.length > Math.ceil(maxDecodedBytes / 3) * 4
        ? base64.slice(0, Math.ceil(maxDecodedBytes / 3) * 4)
        : base64;
    const binary = atob(slice);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function bytesStartWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function bytesContainSequence(bytes: Uint8Array, seq: number[]): boolean {
  if (seq.length === 0 || bytes.length < seq.length) return false;
  outer: for (let i = 0; i <= bytes.length - seq.length; i++) {
    for (let j = 0; j < seq.length; j++) {
      if (bytes[i + j] !== seq[j]) continue outer;
    }
    return true;
  }
  return false;
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

/**
 * Verifies OLE2 Compound File magic + WordDocument stream marker for legacy .doc files.
 */
export function isValidLegacyDocBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 512) return false;
  if (!bytesStartWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return false;
  }
  return bytesContainSequence(bytes, WORD_DOC_UTF16LE);
}

/**
 * Verifies ZIP local header, Central Directory structure, and required Word OOXML entries
 * ([Content_Types].xml and word/document.xml) so generic ZIPs or HTML cannot masquerade as DOCX.
 */
export function isValidDocxBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 64) return false;
  if (!bytesStartWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return false;

  const minSearch = Math.max(0, bytes.length - 65558);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return false;

  const cdSize = readUint32LE(bytes, eocdOffset + 12);
  const cdOffset = readUint32LE(bytes, eocdOffset + 16);
  if (cdSize === 0 || cdOffset + cdSize > eocdOffset) return false;

  const entries = new Set<string>();
  let pos = cdOffset;
  const cdEnd = cdOffset + cdSize;
  let guard = 0;

  while (pos + 46 <= cdEnd && guard < 2000) {
    guard++;
    if (
      bytes[pos] !== 0x50 ||
      bytes[pos + 1] !== 0x4b ||
      bytes[pos + 2] !== 0x01 ||
      bytes[pos + 3] !== 0x02
    ) {
      return false;
    }
    const nameLen = readUint16LE(bytes, pos + 28);
    const extraLen = readUint16LE(bytes, pos + 30);
    const commentLen = readUint16LE(bytes, pos + 32);
    const nextPos = pos + 46 + nameLen + extraLen + commentLen;
    if (nextPos > cdEnd || nameLen === 0 || nameLen > 512) return false;

    let name = '';
    for (let i = 0; i < nameLen; i++) {
      name += String.fromCharCode(bytes[pos + 46 + i]);
    }
    entries.add(name.toLowerCase());
    pos = nextPos;
  }

  return entries.has('[content_types].xml') && entries.has('word/document.xml');
}

export function hasValidBase64MagicSignature(mime: string, base64Payload: string): boolean {
  const needsFullDecode =
    mime === 'text/plain' ||
    mime === 'application/msword' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const bytes = decodeBase64Bytes(base64Payload, needsFullDecode ? undefined : 8192);
  if (!bytes || bytes.length === 0) return false;

  switch (mime) {
    case 'application/pdf':
      return bytesStartWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case 'image/png':
      return bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/jpeg':
      return bytesStartWith(bytes, [0xff, 0xd8, 0xff]);
    case 'image/webp':
      return (
        bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
        bytesStartWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case 'text/plain': {
      // Reject prohibited C0 controls & DEL while preserving TAB (0x09), LF (0x0A), and CR (0x0D)
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        if (
          b === 0x7f ||
          (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d)
        ) {
          return false;
        }
      }
      if (typeof TextDecoder !== 'function') {
        return false;
      }
      let decodedText = '';
      try {
        decodedText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        return false;
      }
      if (
        /(?:<\s*(?:!doctype\s+html|html|head|body|script|svg|iframe|object|embed)\b|\bon[a-z]{2,}\s*=)/i.test(
          decodedText
        )
      ) {
        return false;
      }
      return true;
    }
    case 'application/msword':
      return isValidLegacyDocBytes(bytes);
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return isValidDocxBytes(bytes);
    default:
      return false;
  }
}

/**
 * Returns true when a reference is an unresolved internal media:// storage pointer.
 */
export function isUnresolvedMediaRef(rawRef?: string | null): boolean {
  return typeof rawRef === 'string' && rawRef.trim().startsWith('media://');
}

/**
 * Validates supported Base64 data URIs with strict MIME allowlist, RFC 4648 Base64 syntax,
 * and decoded file signature / container verification.
 */
export function getSafeResourceDataUrl(
  rawRef?: string | null,
  options: SafeResourceHrefOptions = {}
): string {
  if (typeof rawRef !== 'string') return '';
  if (/[\u0000-\u001F\u007F]/.test(rawRef)) return '';

  const trimmed = rawRef.trim();
  if (!trimmed) return '';

  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return '';

  const header = trimmed.slice(0, commaIdx);
  const payload = trimmed.slice(commaIdx + 1);

  const headerMatch = header.match(
    /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;charset=([a-z0-9._-]+))?;base64$/i
  );
  if (!headerMatch) return '';

  const mime = headerMatch[1].toLowerCase();
  const charset = headerMatch[2]?.toLowerCase();

  const isAllowed =
    SAFE_RESOURCE_BASE64_MIMES.has(mime) ||
    Boolean(options.allowOfficeDocuments && LEGACY_OFFICE_BASE64_MIMES.has(mime));
  if (!isAllowed) return '';

  if (!payload || !BASE64_PAYLOAD_RE.test(payload)) {
    return '';
  }

  if (!hasValidBase64MagicSignature(mime, payload)) {
    return '';
  }

  return charset ? `data:${mime};charset=${charset};base64,${payload}` : `data:${mime};base64,${payload}`;
}

/**
 * Validates either a supported Base64 data URI or a strict external HTTPS resource URL.
 * Rejects unresolved media:// refs, http:// URLs, javascript:, data:text/html, GIF, etc.
 */
export function getSafeResourceHref(
  rawRef?: string | null,
  options: SafeResourceHrefOptions = {}
): string {
  if (typeof rawRef !== 'string') return '';
  if (/[\u0000-\u001F\u007F]/.test(rawRef)) return '';

  const trimmed = rawRef.trim();
  if (!trimmed || isUnresolvedMediaRef(trimmed)) return '';

  if (trimmed.toLowerCase().startsWith('data:')) {
    return getSafeResourceDataUrl(trimmed, options);
  }

  return getSafeHttpsUrl(trimmed);
}

/**
 * Converts a validated Base64 data URI into a typed Blob without executing scripts.
 */
export function validatedDataUrlToBlob(
  safeDataUrl: string,
  options: SafeResourceHrefOptions = {}
): Blob | null {
  const verified = getSafeResourceDataUrl(safeDataUrl, options);
  if (!verified || typeof Blob === 'undefined' || typeof atob !== 'function') {
    return null;
  }

  try {
    const commaIdx = verified.indexOf(',');
    const header = verified.slice(0, commaIdx);
    const base64 = verified.slice(commaIdx + 1);
    const mimeMatch = header.match(/^data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1].toLowerCase() : 'application/octet-stream';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function triggerAnchorDownload(href: string, downloadFileName?: string): void {
  const link = document.createElement('a');
  link.href = href;
  if (downloadFileName) {
    link.download = sanitizeFileName(downloadFileName);
  }
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function triggerExternalTabOpen(httpsHref: string): void {
  const link = document.createElement('a');
  link.href = httpsHref;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Safely opens a validated Base64 PDF in a new tab via an ephemeral Blob URL.
 */
export function openValidatedPdfInNewTab(rawRef?: string | null): ResourceDownloadResult {
  try {
    if (isUnresolvedMediaRef(rawRef)) {
      return {
        ok: false,
        message: 'This file is still syncing from storage. Please try again in a moment.',
      };
    }

    const safeData = getSafeResourceDataUrl(rawRef);
    if (!safeData || !safeData.startsWith('data:application/pdf;base64,')) {
      return {
        ok: false,
        message: 'Only verified uploaded PDFs can be opened directly as a Blob preview.',
      };
    }

    const blob = validatedDataUrlToBlob(safeData);
    if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return {
        ok: false,
        message: 'Your browser cannot open Blob PDF previews directly. Use Download instead.',
      };
    }

    const objectUrl = URL.createObjectURL(blob);
    triggerExternalTabOpen(objectUrl);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'Unable to open PDF preview. Please try downloading the file instead.',
    };
  }
}

/**
 * Validates and downloads a CV, legacy uploaded file, or binary/HTTPS document ref.
 */
export function triggerSafeDocumentDownload(
  rawRef?: string | null,
  fileName?: string | null
): ResourceDownloadResult {
  try {
    if (isUnresolvedMediaRef(rawRef)) {
      return {
        ok: false,
        message: 'This file is still syncing from storage. Please try again in a moment.',
      };
    }

    const safeHref = getSafeResourceHref(rawRef, { allowOfficeDocuments: true });
    if (!safeHref) {
      return {
        ok: false,
        message: 'This file reference has an unsupported or unsafe format.',
      };
    }

    if (safeHref.startsWith('https://')) {
      triggerExternalTabOpen(safeHref);
      return { ok: true };
    }

    const blob = validatedDataUrlToBlob(safeHref, { allowOfficeDocuments: true });
    if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(objectUrl, fileName || 'document');
      if (typeof window !== 'undefined') {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2_000);
      }
      return { ok: true };
    }

    triggerAnchorDownload(safeHref, fileName || 'document');
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'Unable to start the download. Please check your browser download settings.',
    };
  }
}

export function triggerStudyResourceDownload(item: StudyResource): ResourceDownloadResult {
  try {
    const rawRef = (item.mediaRef || '').trim();
    if (isUnresolvedMediaRef(rawRef)) {
      return {
        ok: false,
        message: 'This file is still syncing from storage. Please try again in a moment.',
      };
    }

    if (rawRef) {
      const safeHref = getSafeResourceHref(rawRef, { allowOfficeDocuments: true });
      if (!safeHref) {
        return {
          ok: false,
          message: 'This resource link has an unsupported or unsafe format.',
        };
      }

      if (safeHref.startsWith('https://')) {
        triggerExternalTabOpen(safeHref);
        return { ok: true };
      }

      return triggerSafeDocumentDownload(safeHref, item.fileName || `${item.title}.pdf`);
    }

    // Generate clean downloadable summary file for text study sheets without binary attachment
    const textContent = `${item.title}\nCategory: ${item.category} (${item.subjectArea})\nUpdated: ${item.uploadedAt}\n\n${item.description}\n\nSource: rishiramthapa.com.np`;
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerAnchorDownload(url, item.fileName || `${item.id}.txt`);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'Unable to start the download. Please check your browser download settings.',
    };
  }
}

/**
 * Classifies a resource ONLY after validating its mediaRef via getSafeResourceHref.
 * Never classifies an unsafe URL as pdf/image purely from filename suffixes.
 */
export function getResourcePreviewKind(item: StudyResource): ResourcePreviewKind {
  const rawRef = (item.mediaRef || '').trim();
  if (!rawRef) {
    return 'text';
  }

  if (isUnresolvedMediaRef(rawRef)) {
    return 'syncing';
  }

  const safeHref = getSafeResourceHref(rawRef, { allowOfficeDocuments: true });
  if (!safeHref) {
    return 'invalid';
  }

  if (safeHref.startsWith('data:')) {
    if (safeHref.startsWith('data:application/pdf;base64,')) {
      return 'pdf';
    }
    if (
      safeHref.startsWith('data:image/png;base64,') ||
      safeHref.startsWith('data:image/jpeg;base64,') ||
      safeHref.startsWith('data:image/webp;base64,')
    ) {
      return 'image';
    }
    return 'text';
  }

  try {
    const pathname = new URL(safeHref).pathname.toLowerCase();
    if (pathname.endsWith('.pdf')) {
      return 'pdf';
    }
    if (/\.(png|jpe?g|webp)$/i.test(pathname)) {
      return 'image';
    }
  } catch {
    return 'invalid';
  }

  return 'external';
}

