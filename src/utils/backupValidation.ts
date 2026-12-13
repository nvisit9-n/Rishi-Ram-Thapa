import {
  BODY_FONT_OPTIONS,
  DEFAULT_SITE_DATA,
  DISPLAY_FONT_OPTIONS,
  PortfolioSiteData,
  SectionVisibility,
  ThemeConfig,
} from '../data/siteData';
import { sanitizeFileName } from './fileHelpers';
import {
  getSafeResourceDataUrl,
  isUnresolvedMediaRef,
} from './resourceDownload';
import {
  getSafeExternalUrl,
  getSafeHttpsUrl,
  getSafeMailtoUrl,
} from './url';

/**
 * Backup payload & structural guard ceilings grounded in application architecture:
 * - Single Firestore doc limit: 1 MiB (media blobs live in portfolio_media <= 890 KB Data URL)
 * - Flow A (PortfolioSiteData) hydrated in memory typically ranges from ~15 KB (defaults) to
 *   ~8-10 MB with portrait (~220 KB), CV (~890 KB), and up to 40 compressed project/article assets.
 * - Flow B (SiteBackupBundle v1) adds CMS collections + up to 120 cached media assets.
 */
export const MAX_SITE_BACKUP_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_BUNDLE_BACKUP_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_MEDIA_DATA_URL_LENGTH = 890_000;
export const MAX_MEDIA_ASSETS_COUNT = 120;
export const MAX_JSON_DEPTH = 24;
export const MAX_STRUCTURAL_NODES = 25_000;
export const MAX_STRING_TOKEN_LENGTH = 950_000;
export const FIRESTORE_HARD_DOC_BYTES = 1_048_576; // 1 MiB
export const SAFE_FIRESTORE_DOC_BYTES = 850_000; // Conservative ceiling below 1 MiB for framing + doc path overhead
export const MAX_PERSISTED_URL_LENGTH = 400; // Matches firestore.rules URL ref maxLen

export const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const PRIVILEGED_AND_AUTH_KEYS = new Set([
  'ownerUid',
  'uid',
  'isOwner',
  'apiKey',
  'authToken',
  'refreshToken',
  'password',
  'secret',
]);
export const INTERNAL_DOC_META_KEYS = new Set([
  ...PRIVILEGED_AND_AUTH_KEYS,
  'schemaVersion',
  'createdAt',
  'updatedAt',
]);

const VALID_DISPLAY_FONTS = new Set<string>(DISPLAY_FONT_OPTIONS.map((f) => f.value));
const VALID_BODY_FONTS = new Set<string>(BODY_FONT_OPTIONS.map((f) => f.value));
const VALID_HEADING_SCALES = new Set<string>(['compact', 'balanced', 'editorial']);
const VALID_CARD_RADIUS = new Set<string>(['sharp', 'balanced', 'soft']);
const VALID_THUMBNAIL_MODES = new Set<string>(['single', 'collage']);
const VALID_THUMBNAIL_RATIOS = new Set<string>(['4:3', '6:7', '1:1', '16:9']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const MEDIA_POINTER_RE = /^media:\/\/[a-zA-Z0-9_-]{1,128}$/;
export const MEDIA_ID_FORMAT_RE = /^m_[0-9a-z]+_[0-9a-z]+_[0-9a-z]+$/;
const FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SLUG_RE = /^[a-z0-9-]+$/;
const LOCAL_ASSET_PATH_RE = /^\/(?:src\/)?assets\/[a-zA-Z0-9_./-]{1,240}$/;
const SECTION_VISIBILITY_KEYS: (keyof SectionVisibility)[] = [
  'highlights',
  'portfolio',
  'services',
  'about',
  'learning',
  'initiative',
  'insights',
  'skills',
  'files',
];

export type BackupFormatKind = 'site_data' | 'site_backup_bundle';

export interface FileCheckResult {
  ok: boolean;
  error?: string;
}

export interface JsonPreScanResult {
  ok: boolean;
  error?: string;
  maxDepth: number;
  nodeCount: number;
}

export interface ParsedBackupJsonResult {
  ok: boolean;
  value?: Record<string, unknown>;
  error?: string;
}

export interface ValidatedSiteDataResult {
  ok: boolean;
  data: PortfolioSiteData | null;
  errors: string[];
  warnings: string[];
  referencedMediaIds: string[];
  strippedPrivilegedKeys: string[];
  dehydratedFirestoreBytes?: number;
}

export interface DetectedSiteImportResult {
  ok: boolean;
  format: BackupFormatKind | 'unknown';
  siteData: PortfolioSiteData | null;
  errors: string[];
  warnings: string[];
  referencedMediaIds: string[];
  missingMediaIds: string[];
  hydratedMediaCount: number;
  checksumVerified: boolean;
  backupVersion?: number;
}

/**
 * Computes the canonical FNV-1a dual-hash document ID used by portfolio_media/{mediaId}.
 */
export function computeMediaId(dataUrl: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < dataUrl.length; i++) {
    const ch = dataUrl.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36);
  const part2 = (h2 >>> 0).toString(36);
  return `m_${part1}_${part2}_${dataUrl.length.toString(36)}`;
}

export function measureUtf8Bytes(text: string): number {
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(text).length;
  }
  return unescape(encodeURIComponent(text)).length;
}

function countPayloadNodes(value: unknown, depth = 0): number {
  if (depth > 32 || value === null || typeof value !== 'object') return 1;
  if (Array.isArray(value)) {
    let total = 1;
    for (let i = 0; i < value.length; i++) {
      total += countPayloadNodes(value[i], depth + 1);
    }
    return total;
  }
  let total = 1;
  for (const k of Object.keys(value as Record<string, unknown>)) {
    total += countPayloadNodes((value as Record<string, unknown>)[k], depth + 1);
  }
  return total;
}

/**
 * Estimates actual serialized Firestore document UTF-8 bytes including document path,
 * field framing overhead, and Firestore timestamp/metadata fields.
 */
export function measureFirestoreDocUtf8Bytes(
  docPayload: unknown,
  docPath = 'portfolio_site/main'
): number {
  const jsonText = JSON.stringify(docPayload);
  const jsonBytes = measureUtf8Bytes(jsonText);
  const pathBytes = measureUtf8Bytes(docPath) + 48;
  const framingOverhead = countPayloadNodes(docPayload) * 4 + 96;
  return jsonBytes + pathBytes + framingOverhead;
}

function dehydrateRefForSizeCheck(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.toLowerCase().startsWith('data:')) {
    return `media://${computeMediaId(trimmed)}`;
  }
  return trimmed;
}

export function dehydrateSiteDataForFirestoreSize(siteData: PortfolioSiteData): Record<string, unknown> {
  return {
    schemaVersion: 1,
    ownerUid: 'owner_uid_placeholder_000000000000',
    createdAt: '1970-01-01T00:00:00.000Z',
    updatedAt: '1970-01-01T00:00:00.000Z',
    ...siteData,
    portraitDataUrl: siteData.portraitDataUrl ? dehydrateRefForSizeCheck(siteData.portraitDataUrl) : null,
    cvDataUrl: siteData.cvDataUrl ? dehydrateRefForSizeCheck(siteData.cvDataUrl) : null,
    initiative: {
      ...siteData.initiative,
      imageUrl: dehydrateRefForSizeCheck(siteData.initiative.imageUrl),
    },
    projects: siteData.projects.map((p) => ({
      ...p,
      imageUrl: dehydrateRefForSizeCheck(p.imageUrl),
      ...(Array.isArray(p.galleryImages)
        ? { galleryImages: p.galleryImages.map((g) => dehydrateRefForSizeCheck(g)) }
        : {}),
    })),
    articles: siteData.articles.map((a) => ({
      ...a,
      imageUrl: dehydrateRefForSizeCheck(a.imageUrl),
    })),
    customPages: siteData.customPages.map((pg) => ({
      ...pg,
      bannerImage: dehydrateRefForSizeCheck(pg.bannerImage),
      blocks: pg.blocks.map((blk) => ({
        ...blk,
        imageUrl: dehydrateRefForSizeCheck(blk.imageUrl),
      })),
    })),
    uploadedFiles: siteData.uploadedFiles.map((f) => ({
      ...f,
      dataUrl: dehydrateRefForSizeCheck(f.dataUrl),
    })),
  };
}

export function measureDehydratedSiteDataUtf8Bytes(siteData: PortfolioSiteData): number {
  const dehydrated = dehydrateSiteDataForFirestoreSize(siteData);
  return measureFirestoreDocUtf8Bytes(dehydrated, 'portfolio_site/main');
}

export async function computeSha256Details(text: string): Promise<{
  algorithm: 'SHA-256' | 'UNAVAILABLE';
  hash: string;
}> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return {
      algorithm: 'SHA-256',
      hash: hashArray.map((b) => b.toString(16).padStart(2, '0')).join(''),
    };
  }
  return { algorithm: 'UNAVAILABLE', hash: '' };
}

export async function computeSha256Hex(text: string): Promise<string> {
  const details = await computeSha256Details(text);
  if (details.algorithm !== 'SHA-256') {
    throw new Error(
      'WebCrypto SHA-256 is unavailable in this browser context. Use HTTPS or localhost to verify/export SHA-256 backups.'
    );
  }
  return details.hash;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isValidFirestoreDocIdStrict(id: unknown): id is string {
  return typeof id === 'string' && FIRESTORE_ID_RE.test(id);
}

export function isValidMediaPointer(raw: string): boolean {
  return MEDIA_POINTER_RE.test(raw.trim());
}

export function extractMediaId(raw: string): string | null {
  const trimmed = raw.trim();
  return MEDIA_POINTER_RE.test(trimmed) ? trimmed.slice('media://'.length) : null;
}

export function isValidIsoOrCalendarDateString(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 40 || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return false;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }
  const parsed = Date.parse(trimmed);
  return !Number.isNaN(parsed);
}

export function isValidOptionalDisplayDate(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  if (/[\u0000-\u001F\u007F]/.test(raw) || raw.length > 40) return false;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return isValidIsoOrCalendarDateString(trimmed);
  }
  return true;
}

/**
 * Validates selected backup file metadata before reading file.text() into memory.
 */
export function validateBackupFileMetadata(
  file: Pick<File, 'name' | 'size' | 'type'>,
  maxBytes: number = MAX_SITE_BACKUP_FILE_BYTES
): FileCheckResult {
  const name = (file.name || '').trim();
  if (!name.toLowerCase().endsWith('.json')) {
    return {
      ok: false,
      error: 'Unsupported file type. Please choose a valid .json backup file.',
    };
  }

  const mime = (file.type || '').toLowerCase().trim();
  if (
    mime &&
    mime !== 'application/json' &&
    mime !== 'text/json' &&
    mime !== 'application/x-json'
  ) {
    return {
      ok: false,
      error: `Unsupported file MIME type "${mime}". Expected a JSON backup file.`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: 'The selected backup file is empty.',
    };
  }

  if (file.size > maxBytes) {
    const limitMb = (maxBytes / (1024 * 1024)).toFixed(0);
    const actualMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      error: `Backup file (${actualMb} MB) exceeds the ${limitMb} MB safety limit and was rejected before loading.`,
    };
  }

  return { ok: true };
}

function decodeJsonKeyToken(rawInner: string): string | null {
  let out = '';
  for (let i = 0; i < rawInner.length; i++) {
    const ch = rawInner[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    i++;
    if (i >= rawInner.length) return null;
    const esc = rawInner[i];
    switch (esc) {
      case '"':
      case '\\':
      case '/':
        out += esc;
        break;
      case 'b':
        out += '\b';
        break;
      case 'f':
        out += '\f';
        break;
      case 'n':
        out += '\n';
        break;
      case 'r':
        out += '\r';
        break;
      case 't':
        out += '\t';
        break;
      case 'u': {
        const hex = rawInner.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
        out += String.fromCharCode(parseInt(hex, 16));
        i += 4;
        break;
      }
      default:
        return null;
    }
  }
  return out;
}

/**
 * Bounded O(N) pre-parse scanner running BEFORE JSON.parse() to reject oversized payloads,
 * non-object roots, excessive nesting depth, structural node floods, oversized string tokens,
 * and dangerous prototype keys (including Unicode-escaped forms) without allocating a deep AST.
 */
export function preScanJsonText(
  rawText: string,
  options: {
    maxChars?: number;
    maxDepth?: number;
    maxNodes?: number;
    maxStringLength?: number;
  } = {}
): JsonPreScanResult {
  const maxChars = options.maxChars ?? MAX_BUNDLE_BACKUP_FILE_BYTES;
  const maxDepth = options.maxDepth ?? MAX_JSON_DEPTH;
  const maxNodes = options.maxNodes ?? MAX_STRUCTURAL_NODES;
  const maxStringLength = options.maxStringLength ?? MAX_STRING_TOKEN_LENGTH;

  if (typeof rawText !== 'string' || rawText.length === 0) {
    return { ok: false, error: 'Backup JSON is empty.', maxDepth: 0, nodeCount: 0 };
  }

  if (rawText.length > maxChars) {
    return {
      ok: false,
      error: `Backup JSON exceeds maximum allowed size (${Math.round(maxChars / (1024 * 1024))} MB).`,
      maxDepth: 0,
      nodeCount: 0,
    };
  }

  let firstNonWs = -1;
  for (let i = 0; i < rawText.length; i++) {
    const code = rawText.charCodeAt(i);
    if (code !== 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) {
      firstNonWs = i;
      break;
    }
  }

  if (firstNonWs === -1) {
    return { ok: false, error: 'Backup JSON is empty.', maxDepth: 0, nodeCount: 0 };
  }

  const rootChar = rawText[firstNonWs];
  if (rootChar === '[') {
    return {
      ok: false,
      error: 'Invalid backup root: expected a JSON object, received a JSON array.',
      maxDepth: 0,
      nodeCount: 0,
    };
  }
  if (rootChar !== '{') {
    return {
      ok: false,
      error: 'Invalid backup root: expected a JSON object.',
      maxDepth: 0,
      nodeCount: 0,
    };
  }

  let depth = 0;
  let peakDepth = 0;
  let nodeCount = 0;
  let inString = false;
  let escaped = false;
  let stringStartIdx = -1;

  for (let i = firstNonWs; i < rawText.length; i++) {
    const code = rawText.charCodeAt(i);

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (code === 0x5c) {
        escaped = true;
        continue;
      }
      if (code < 0x20) {
        return {
          ok: false,
          error: 'Backup JSON contains invalid unescaped control characters.',
          maxDepth: peakDepth,
          nodeCount,
        };
      }
      if (code === 0x22) {
        const strLen = i - stringStartIdx - 1;
        if (strLen > maxStringLength) {
          return {
            ok: false,
            error: `A string field in the backup exceeds the ${Math.round(maxStringLength / 1024)} KB limit.`,
            maxDepth: peakDepth,
            nodeCount,
          };
        }
        // Check if this string is an object key (followed by optional whitespace + ':')
        // Up to 80 raw chars covers fully Unicode-escaped forms like "construct\u006fr" (66 chars max)
        if (strLen > 0 && strLen <= 80) {
          let j = i + 1;
          while (
            j < rawText.length &&
            (rawText.charCodeAt(j) === 0x20 ||
              rawText.charCodeAt(j) === 0x09 ||
              rawText.charCodeAt(j) === 0x0a ||
              rawText.charCodeAt(j) === 0x0d)
          ) {
            j++;
          }
          if (rawText[j] === ':') {
            const rawToken = rawText.slice(stringStartIdx + 1, i);
            const decodedKey = rawToken.includes('\\')
              ? decodeJsonKeyToken(rawToken)
              : rawToken;
            if (decodedKey !== null && DANGEROUS_OBJECT_KEYS.has(decodedKey)) {
              return {
                ok: false,
                error: `Backup JSON contains forbidden object key "${decodedKey}".`,
                maxDepth: peakDepth,
                nodeCount,
              };
            }
          }
        }
        inString = false;
      }
      continue;
    }

    if (code === 0x22) {
      inString = true;
      escaped = false;
      stringStartIdx = i;
      continue;
    }

    if (code === 0x7b || code === 0x5b) {
      depth++;
      nodeCount++;
      if (depth > peakDepth) peakDepth = depth;
      if (depth > maxDepth) {
        return {
          ok: false,
          error: `Backup JSON exceeds maximum nesting depth (${maxDepth}).`,
          maxDepth: peakDepth,
          nodeCount,
        };
      }
      if (nodeCount > maxNodes) {
        return {
          ok: false,
          error: `Backup JSON exceeds maximum item limit (${maxNodes} nodes).`,
          maxDepth: peakDepth,
          nodeCount,
        };
      }
    } else if (code === 0x7d || code === 0x5d) {
      depth--;
    } else if (code === 0x2c) {
      nodeCount++;
      if (nodeCount > maxNodes) {
        return {
          ok: false,
          error: `Backup JSON exceeds maximum item limit (${maxNodes} nodes).`,
          maxDepth: peakDepth,
          nodeCount,
        };
      }
    }
  }

  return { ok: true, maxDepth: peakDepth, nodeCount };
}

function verifyParsedObjectSafety(value: unknown, depth = 0): string | null {
  if (depth > MAX_JSON_DEPTH) {
    return `Backup JSON exceeds maximum nesting depth (${MAX_JSON_DEPTH}).`;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const err = verifyParsedObjectSafety(value[i], depth + 1);
      if (err) return err;
    }
    return null;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return 'Backup JSON contains non-plain object prototype.';
    }
    const keys = Object.getOwnPropertyNames(value);
    for (const k of keys) {
      if (DANGEROUS_OBJECT_KEYS.has(k)) {
        return `Backup JSON contains forbidden object key "${k}".`;
      }
      const err = verifyParsedObjectSafety((value as Record<string, unknown>)[k], depth + 1);
      if (err) return err;
    }
  }
  return null;
}

/**
 * Safely parses JSON after bounded pre-scan and validates plain-object/prototype safety.
 */
export function parseBackupJsonSafely(
  rawText: string,
  maxChars: number = MAX_BUNDLE_BACKUP_FILE_BYTES
): ParsedBackupJsonResult {
  const preScan = preScanJsonText(rawText, { maxChars });
  if (!preScan.ok) {
    return { ok: false, error: preScan.error };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Could not parse backup file. Ensure it is valid JSON.' };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, error: 'Invalid backup root: expected a JSON object.' };
  }

  const safetyErr = verifyParsedObjectSafety(parsed);
  if (safetyErr) {
    return { ok: false, error: safetyErr };
  }

  return { ok: true, value: parsed };
}

/**
 * Recursively strips privileged/authentication metadata and any dangerous keys
 * while recording privileged keys found for transparency warnings.
 */
export function stripSensitiveAndInternalFields<T>(
  value: T,
  keysToStrip: Set<string> = PRIVILEGED_AND_AUTH_KEYS,
  foundOut?: Set<string>
): T {
  if (Array.isArray(value)) {
    return value.map((item) =>
      stripSensitiveAndInternalFields(item, keysToStrip, foundOut)
    ) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.getOwnPropertyNames(value)) {
      if (DANGEROUS_OBJECT_KEYS.has(k)) {
        foundOut?.add(k);
        continue;
      }
      if (keysToStrip.has(k)) {
        foundOut?.add(k);
        continue;
      }
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        out[k] = stripSensitiveAndInternalFields(v, keysToStrip, foundOut);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Validates an image or document reference (HTTPS URL, supported Data URL with signature check,
 * validated media:// pointer, or bundled local asset path).
 */
export function validateMediaOrDocumentRef(
  rawValue: unknown,
  fieldLabel: string,
  options: {
    allowEmpty?: boolean;
    allowOfficeDocuments?: boolean;
    allowLocalAssetPath?: boolean;
    allowHttpExternal?: boolean;
    referencedMediaIds?: Set<string>;
  } = {}
): { ok: boolean; value: string; error?: string } {
  if (typeof rawValue !== 'string') {
    return { ok: false, value: '', error: `${fieldLabel} must be a string.` };
  }
  if (/[\u0000-\u001F\u007F]/.test(rawValue)) {
    return { ok: false, value: '', error: `${fieldLabel} contains invalid control characters.` };
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    if (options.allowEmpty !== false) {
      return { ok: true, value: '' };
    }
    return { ok: false, value: '', error: `${fieldLabel} cannot be empty.` };
  }

  if (isUnresolvedMediaRef(trimmed)) {
    if (!isValidMediaPointer(trimmed) || trimmed.length > MAX_PERSISTED_URL_LENGTH) {
      return {
        ok: false,
        value: '',
        error: `${fieldLabel} has an invalid media:// reference format.`,
      };
    }
    const id = extractMediaId(trimmed);
    if (id) options.referencedMediaIds?.add(id);
    return { ok: true, value: trimmed };
  }

  if (options.allowLocalAssetPath && LOCAL_ASSET_PATH_RE.test(trimmed) && !trimmed.includes('..')) {
    if (trimmed.length > MAX_PERSISTED_URL_LENGTH) {
      return {
        ok: false,
        value: '',
        error: `${fieldLabel} exceeds maximum length (${MAX_PERSISTED_URL_LENGTH} characters).`,
      };
    }
    return { ok: true, value: trimmed };
  }

  if (trimmed.toLowerCase().startsWith('data:')) {
    if (trimmed.length > MAX_MEDIA_DATA_URL_LENGTH) {
      return {
        ok: false,
        value: '',
        error: `${fieldLabel} exceeds the ${Math.round(MAX_MEDIA_DATA_URL_LENGTH / 1024)} KB embedded media limit.`,
      };
    }
    const safeData = getSafeResourceDataUrl(trimmed, {
      allowOfficeDocuments: options.allowOfficeDocuments,
    });
    if (!safeData) {
      return {
        ok: false,
        value: '',
        error: `${fieldLabel} contains an unsupported MIME type, invalid Base64, or mismatched binary file signature.`,
      };
    }
    if (!options.allowOfficeDocuments && !safeData.startsWith('data:image/')) {
      return {
        ok: false,
        value: '',
        error: `${fieldLabel} must be a supported raster image (PNG, JPEG, or WebP).`,
      };
    }
    return { ok: true, value: safeData };
  }

  const safeUrl = options.allowHttpExternal
    ? getSafeExternalUrl(trimmed)
    : getSafeHttpsUrl(trimmed);
  if (!safeUrl) {
    return {
      ok: false,
      value: '',
      error: `${fieldLabel} must be a valid ${options.allowHttpExternal ? 'http(s)://' : 'https://'} URL or verified embedded media.`,
    };
  }
  if (safeUrl.length > MAX_PERSISTED_URL_LENGTH) {
    return {
      ok: false,
      value: '',
      error: `${fieldLabel} exceeds maximum persisted URL length (${MAX_PERSISTED_URL_LENGTH} characters; got ${safeUrl.length}). Shorten the URL instead of truncating it.`,
    };
  }
  return { ok: true, value: safeUrl };
}

function validateStringField(
  raw: unknown,
  fieldLabel: string,
  options: {
    required?: boolean;
    maxLen: number;
    defaultVal?: string;
    warnings?: string[];
  }
): { ok: boolean; value: string; error?: string } {
  if (raw === undefined) {
    if (options.required) {
      return { ok: false, value: '', error: `${fieldLabel} is required.` };
    }
    if (options.defaultVal !== undefined) {
      options.warnings?.push(`Applied default value for missing legacy field "${fieldLabel}".`);
      return { ok: true, value: options.defaultVal };
    }
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, value: '', error: `${fieldLabel} must be text.` };
  }
  if (raw.length > options.maxLen) {
    return {
      ok: false,
      value: '',
      error: `${fieldLabel} exceeds maximum length (${options.maxLen} characters).`,
    };
  }
  if (options.required && !raw.trim()) {
    return { ok: false, value: '', error: `${fieldLabel} cannot be empty.` };
  }
  return { ok: true, value: raw };
}

function validateStringArrayField(
  raw: unknown,
  fieldLabel: string,
  maxItems: number,
  maxItemLen: number,
  defaultItems?: string[],
  warnings?: string[]
): { ok: boolean; value: string[]; error?: string } {
  if (raw === undefined) {
    if (defaultItems) {
      warnings?.push(`Applied default list for missing legacy field "${fieldLabel}".`);
      return { ok: true, value: [...defaultItems] };
    }
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, value: [], error: `${fieldLabel} must be an array.` };
  }
  if (raw.length > maxItems) {
    return { ok: false, value: [], error: `${fieldLabel} exceeds maximum of ${maxItems} items.` };
  }
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (typeof item !== 'string') {
      return { ok: false, value: [], error: `${fieldLabel}[${i}] must be text.` };
    }
    if (item.length > maxItemLen) {
      return {
        ok: false,
        value: [],
        error: `${fieldLabel}[${i}] exceeds ${maxItemLen} characters.`,
      };
    }
    out.push(item);
  }
  return { ok: true, value: out };
}

/**
 * Deeply validates and normalizes PortfolioSiteData against DEFAULT_SITE_DATA and TypeScript types.
 * Rejects wrong types, nested nulls, dangerous keys, unsafe URLs, malformed Base64/signatures,
 * invalid numbers/dates, and duplicate IDs BEFORE any state or storage mutation.
 */
export function validateAndNormalizeSiteData(rawInput: unknown): ValidatedSiteDataResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const referencedMediaIds = new Set<string>();
  const strippedPrivilegedSet = new Set<string>();

  if (!isPlainRecord(rawInput)) {
    return {
      ok: false,
      data: null,
      errors: ['Site backup root must be a plain JSON object.'],
      warnings: [],
      referencedMediaIds: [],
      strippedPrivilegedKeys: [],
    };
  }

  const safetyErr = verifyParsedObjectSafety(rawInput);
  if (safetyErr) {
    return {
      ok: false,
      data: null,
      errors: [safetyErr],
      warnings: [],
      referencedMediaIds: [],
      strippedPrivilegedKeys: [],
    };
  }

  const sanitizedRaw = stripSensitiveAndInternalFields(
    rawInput,
    INTERNAL_DOC_META_KEYS,
    strippedPrivilegedSet
  ) as Record<string, unknown>;

  if (strippedPrivilegedSet.size > 0) {
    warnings.push(
      `Stripped non-importable metadata key(s): ${Array.from(strippedPrivilegedSet).join(', ')}.`
    );
  }

  // Top-level branding & identity strings
  const nameRes = validateStringField(sanitizedRaw.name, 'name', {
    required: true,
    maxLen: 120,
  });
  if (!nameRes.ok) errors.push(nameRes.error!);

  const taglineRes = validateStringField(sanitizedRaw.tagline, 'tagline', {
    maxLen: 200,
    defaultVal: DEFAULT_SITE_DATA.tagline,
    warnings,
  });
  if (!taglineRes.ok) errors.push(taglineRes.error!);

  const heroBadgeRes = validateStringField(sanitizedRaw.heroBadge, 'heroBadge', {
    maxLen: 160,
    defaultVal: DEFAULT_SITE_DATA.heroBadge,
    warnings,
  });
  if (!heroBadgeRes.ok) errors.push(heroBadgeRes.error!);

  const heroIntroRes = validateStringField(sanitizedRaw.heroIntro, 'heroIntro', {
    maxLen: 600,
    defaultVal: DEFAULT_SITE_DATA.heroIntro,
    warnings,
  });
  if (!heroIntroRes.ok) errors.push(heroIntroRes.error!);

  const brandStatementRes = validateStringField(sanitizedRaw.brandStatement, 'brandStatement', {
    maxLen: 800,
    defaultVal: DEFAULT_SITE_DATA.brandStatement,
    warnings,
  });
  if (!brandStatementRes.ok) errors.push(brandStatementRes.error!);

  const footerTaglineRes = validateStringField(sanitizedRaw.footerTagline, 'footerTagline', {
    maxLen: 200,
    defaultVal: DEFAULT_SITE_DATA.footerTagline,
    warnings,
  });
  if (!footerTaglineRes.ok) errors.push(footerTaglineRes.error!);

  // Portrait & CV
  let portraitDataUrl: string | null = null;
  if (sanitizedRaw.portraitDataUrl !== undefined && sanitizedRaw.portraitDataUrl !== null) {
    const pCheck = validateMediaOrDocumentRef(sanitizedRaw.portraitDataUrl, 'portraitDataUrl', {
      allowEmpty: true,
      allowOfficeDocuments: false,
      allowLocalAssetPath: true,
      referencedMediaIds,
    });
    if (!pCheck.ok) errors.push(pCheck.error!);
    else portraitDataUrl = pCheck.value || null;
  }

  let cvFileName: string | null = null;
  if (sanitizedRaw.cvFileName !== undefined && sanitizedRaw.cvFileName !== null) {
    if (typeof sanitizedRaw.cvFileName !== 'string' || sanitizedRaw.cvFileName.length > 180) {
      errors.push('cvFileName must be a string (max 180 characters) or null.');
    } else {
      const cleaned = sanitizeFileName(sanitizedRaw.cvFileName);
      if (cleaned !== sanitizedRaw.cvFileName.trim()) {
        warnings.push('Sanitized unsafe characters in cvFileName.');
      }
      cvFileName = cleaned;
    }
  }

  let cvDataUrl: string | null = null;
  if (sanitizedRaw.cvDataUrl !== undefined && sanitizedRaw.cvDataUrl !== null) {
    const cCheck = validateMediaOrDocumentRef(sanitizedRaw.cvDataUrl, 'cvDataUrl', {
      allowEmpty: true,
      allowOfficeDocuments: true,
      referencedMediaIds,
    });
    if (!cCheck.ok) errors.push(cCheck.error!);
    else cvDataUrl = cCheck.value || null;
  }

  // Theme (deep validation, no shallow blind overwrite)
  let theme: ThemeConfig = { ...DEFAULT_SITE_DATA.theme };
  if (sanitizedRaw.theme !== undefined) {
    if (!isPlainRecord(sanitizedRaw.theme)) {
      errors.push('theme must be a valid object.');
    } else {
      const rawTheme = sanitizedRaw.theme;
      for (const colorKey of ['primaryColor', 'accentColor', 'softSurfaceColor'] as const) {
        if (rawTheme[colorKey] !== undefined) {
          if (typeof rawTheme[colorKey] !== 'string' || !HEX_COLOR_RE.test(rawTheme[colorKey] as string)) {
            errors.push(`theme.${colorKey} must be a valid hex color (e.g. #102747).`);
          } else {
            theme[colorKey] = rawTheme[colorKey] as string;
          }
        }
      }
      if (rawTheme.displayFont !== undefined) {
        if (typeof rawTheme.displayFont !== 'string' || !VALID_DISPLAY_FONTS.has(rawTheme.displayFont)) {
          errors.push(`theme.displayFont "${String(rawTheme.displayFont)}" is not a supported font.`);
        } else {
          theme.displayFont = rawTheme.displayFont as ThemeConfig['displayFont'];
        }
      }
      if (rawTheme.bodyFont !== undefined) {
        if (typeof rawTheme.bodyFont !== 'string' || !VALID_BODY_FONTS.has(rawTheme.bodyFont)) {
          errors.push(`theme.bodyFont "${String(rawTheme.bodyFont)}" is not a supported font.`);
        } else {
          theme.bodyFont = rawTheme.bodyFont as ThemeConfig['bodyFont'];
        }
      }
      if (rawTheme.bodySizePx !== undefined) {
        if (
          typeof rawTheme.bodySizePx !== 'number' ||
          !Number.isFinite(rawTheme.bodySizePx) ||
          rawTheme.bodySizePx < 12 ||
          rawTheme.bodySizePx > 24
        ) {
          errors.push('theme.bodySizePx must be a finite number between 12 and 24.');
        } else {
          theme.bodySizePx = rawTheme.bodySizePx;
        }
      }
      if (rawTheme.lineHeight !== undefined) {
        if (
          typeof rawTheme.lineHeight !== 'number' ||
          !Number.isFinite(rawTheme.lineHeight) ||
          rawTheme.lineHeight < 1.1 ||
          rawTheme.lineHeight > 2.5
        ) {
          errors.push('theme.lineHeight must be a finite number between 1.1 and 2.5.');
        } else {
          theme.lineHeight = rawTheme.lineHeight;
        }
      }
      if (rawTheme.headingTracking !== undefined) {
        if (
          typeof rawTheme.headingTracking !== 'number' ||
          !Number.isFinite(rawTheme.headingTracking) ||
          rawTheme.headingTracking < -0.1 ||
          rawTheme.headingTracking > 0.2
        ) {
          errors.push('theme.headingTracking must be a finite number between -0.1 and 0.2.');
        } else {
          theme.headingTracking = rawTheme.headingTracking;
        }
      }
      if (rawTheme.headingScale !== undefined) {
        if (
          typeof rawTheme.headingScale !== 'string' ||
          !VALID_HEADING_SCALES.has(rawTheme.headingScale)
        ) {
          errors.push('theme.headingScale must be "compact", "balanced", or "editorial".');
        } else {
          theme.headingScale = rawTheme.headingScale as ThemeConfig['headingScale'];
        }
      }
      if (rawTheme.cardRadius !== undefined) {
        if (
          typeof rawTheme.cardRadius !== 'string' ||
          !VALID_CARD_RADIUS.has(rawTheme.cardRadius)
        ) {
          errors.push('theme.cardRadius must be "sharp", "balanced", or "soft".');
        } else {
          theme.cardRadius = rawTheme.cardRadius as ThemeConfig['cardRadius'];
        }
      }
    }
  } else {
    warnings.push('Applied default theme settings for missing legacy "theme" object.');
  }

  // sectionVisibility
  const sectionVisibility: SectionVisibility = { ...DEFAULT_SITE_DATA.sectionVisibility };
  if (sanitizedRaw.sectionVisibility !== undefined) {
    if (!isPlainRecord(sanitizedRaw.sectionVisibility)) {
      errors.push('sectionVisibility must be a valid object.');
    } else {
      for (const k of SECTION_VISIBILITY_KEYS) {
        const val = sanitizedRaw.sectionVisibility[k];
        if (val !== undefined) {
          if (typeof val !== 'boolean') {
            errors.push(`sectionVisibility.${k} must be a boolean.`);
          } else {
            sectionVisibility[k] = val;
          }
        }
      }
    }
  }

  // about
  const about = { ...DEFAULT_SITE_DATA.about };
  if (sanitizedRaw.about !== undefined) {
    if (!isPlainRecord(sanitizedRaw.about)) {
      errors.push('about must be a valid object.');
    } else {
      const aboutKeys = [
        'introduction',
        'educationPlaceholder',
        'skillsSummary',
        'interestsSummary',
        'careerGoalsPlaceholder',
        'personalJourney',
        'experienceSummary',
        'designExpertise',
        'financeFocus',
        'loksewaJourney',
        'visionGoals',
      ] as const;
      for (const key of aboutKeys) {
        const v = sanitizedRaw.about[key];
        if (v !== undefined) {
          if (typeof v !== 'string' || v.length > 3000) {
            errors.push(`about.${key} must be text (max 3000 characters).`);
          } else {
            about[key] = v;
          }
        }
      }
    }
  } else {
    warnings.push('Applied default profile text for missing legacy "about" object.');
  }

  // socials
  const socials = { ...DEFAULT_SITE_DATA.socials };
  if (sanitizedRaw.socials !== undefined) {
    if (!isPlainRecord(sanitizedRaw.socials)) {
      errors.push('socials must be a valid object.');
    } else {
      for (const urlKey of ['behance', 'youtube', 'linkedin', 'github'] as const) {
        const rawUrl = sanitizedRaw.socials[urlKey];
        if (rawUrl !== undefined) {
          if (typeof rawUrl !== 'string') {
            errors.push(`socials.${urlKey} must be text.`);
          } else if (!rawUrl.trim()) {
            socials[urlKey] = '';
          } else {
            const safe = getSafeExternalUrl(rawUrl);
            if (!safe) {
              errors.push(`socials.${urlKey} must be a valid http(s) URL.`);
            } else if (safe.length > MAX_PERSISTED_URL_LENGTH) {
              errors.push(`socials.${urlKey} exceeds maximum URL length (${MAX_PERSISTED_URL_LENGTH} characters).`);
            } else {
              socials[urlKey] = safe;
            }
          }
        }
      }
      if (sanitizedRaw.socials.email !== undefined) {
        const rawEmail = sanitizedRaw.socials.email;
        if (typeof rawEmail !== 'string') {
          errors.push('socials.email must be text.');
        } else if (!rawEmail.trim()) {
          socials.email = '';
        } else if (getSafeMailtoUrl(rawEmail) === '#') {
          errors.push('socials.email must be a valid email address.');
        } else {
          socials.email = rawEmail.trim();
        }
      }
      if (sanitizedRaw.socials.location !== undefined) {
        if (typeof sanitizedRaw.socials.location !== 'string' || sanitizedRaw.socials.location.length > 160) {
          errors.push('socials.location must be text (max 160 characters).');
        } else {
          socials.location = sanitizedRaw.socials.location;
        }
      }
    }
  }

  // initiative
  const initiative = {
    ...DEFAULT_SITE_DATA.initiative,
    pillars: DEFAULT_SITE_DATA.initiative.pillars.map((p) => ({ ...p })),
  };
  if (sanitizedRaw.initiative !== undefined) {
    if (!isPlainRecord(sanitizedRaw.initiative)) {
      errors.push('initiative must be a valid object.');
    } else {
      const initRaw = sanitizedRaw.initiative;
      if (initRaw.name !== undefined) {
        if (typeof initRaw.name !== 'string' || initRaw.name.length > 160) {
          errors.push('initiative.name must be text (max 160 characters).');
        } else {
          initiative.name = initRaw.name;
        }
      }
      if (initRaw.description !== undefined) {
        if (typeof initRaw.description !== 'string' || initRaw.description.length > 2000) {
          errors.push('initiative.description must be text (max 2000 characters).');
        } else {
          initiative.description = initRaw.description;
        }
      }
      if (initRaw.platformUrl !== undefined) {
        if (typeof initRaw.platformUrl !== 'string') {
          errors.push('initiative.platformUrl must be text.');
        } else if (!initRaw.platformUrl.trim()) {
          initiative.platformUrl = '';
        } else {
          const safe = getSafeExternalUrl(initRaw.platformUrl);
          if (!safe) errors.push('initiative.platformUrl must be a valid http(s) URL.');
          else if (safe.length > MAX_PERSISTED_URL_LENGTH) {
            errors.push(`initiative.platformUrl exceeds maximum URL length (${MAX_PERSISTED_URL_LENGTH} characters).`);
          } else initiative.platformUrl = safe;
        }
      }
      if (initRaw.imageUrl !== undefined) {
        const imgCheck = validateMediaOrDocumentRef(initRaw.imageUrl, 'initiative.imageUrl', {
          allowEmpty: true,
          allowLocalAssetPath: true,
          referencedMediaIds,
        });
        if (!imgCheck.ok) errors.push(imgCheck.error!);
        else initiative.imageUrl = imgCheck.value;
      }
      if (initRaw.pillars !== undefined) {
        if (!Array.isArray(initRaw.pillars) || initRaw.pillars.length > 12) {
          errors.push('initiative.pillars must be an array (max 12 items).');
        } else {
          const validPillars: { title: string; detail: string }[] = [];
          initRaw.pillars.forEach((p, idx) => {
            if (!isPlainRecord(p) || typeof p.title !== 'string' || typeof p.detail !== 'string') {
              errors.push(`initiative.pillars[${idx}] must contain string "title" and "detail".`);
            } else if (p.title.length > 160) {
              errors.push(`initiative.pillars[${idx}].title exceeds 160 characters.`);
            } else if (p.detail.length > 600) {
              errors.push(`initiative.pillars[${idx}].detail exceeds 600 characters.`);
            } else {
              validPillars.push({ title: p.title, detail: p.detail });
            }
          });
          initiative.pillars = validPillars;
        }
      }
    }
  }

  // highlights
  let highlights = DEFAULT_SITE_DATA.highlights.map((h) => ({ ...h }));
  if (sanitizedRaw.highlights !== undefined) {
    if (!Array.isArray(sanitizedRaw.highlights)) {
      errors.push('highlights must be an array.');
    } else if (sanitizedRaw.highlights.length > 10) {
      errors.push('highlights cannot exceed 10 items.');
    } else {
      const seen = new Set<string>();
      const out: PortfolioSiteData['highlights'] = [];
      sanitizedRaw.highlights.forEach((h, idx) => {
        if (!isPlainRecord(h)) {
          errors.push(`highlights[${idx}] must be an object.`);
          return;
        }
        if (typeof h.id !== 'string' || !h.id.trim() || h.id.length > 128) {
          errors.push(`highlights[${idx}].id is required (max 128 chars).`);
          return;
        }
        if (seen.has(h.id)) {
          errors.push(`Duplicate highlight ID "${h.id}" at highlights[${idx}].`);
          return;
        }
        seen.add(h.id);
        if (
          typeof h.label !== 'string' ||
          typeof h.valuePlaceholder !== 'string' ||
          typeof h.note !== 'string'
        ) {
          errors.push(`highlights[${idx}] has invalid string fields.`);
          return;
        }
        if (h.label.length > 160) {
          errors.push(`highlights[${idx}].label exceeds 160 characters.`);
          return;
        }
        if (h.valuePlaceholder.length > 200) {
          errors.push(`highlights[${idx}].valuePlaceholder exceeds 200 characters.`);
          return;
        }
        if (h.note.length > 400) {
          errors.push(`highlights[${idx}].note exceeds 400 characters.`);
          return;
        }
        out.push({
          id: h.id,
          label: h.label,
          valuePlaceholder: h.valuePlaceholder,
          note: h.note,
        });
      });
      highlights = out;
    }
  } else {
    warnings.push('Applied default highlights for missing legacy "highlights" list.');
  }

  // projects
  let projects = DEFAULT_SITE_DATA.projects.map((p) => ({ ...p }));
  if (sanitizedRaw.projects !== undefined) {
    if (!Array.isArray(sanitizedRaw.projects)) {
      errors.push('projects must be an array.');
    } else if (sanitizedRaw.projects.length > 40) {
      errors.push('projects cannot exceed 40 items.');
    } else {
      const seen = new Set<string>();
      const out: PortfolioSiteData['projects'] = [];
      sanitizedRaw.projects.forEach((p, idx) => {
        if (!isPlainRecord(p)) {
          errors.push(`projects[${idx}] must be an object.`);
          return;
        }
        if (typeof p.id !== 'string' || !p.id.trim() || p.id.length > 128) {
          errors.push(`projects[${idx}].id is required (max 128 chars).`);
          return;
        }
        if (seen.has(p.id)) {
          errors.push(`Duplicate project ID "${p.id}" at projects[${idx}].`);
          return;
        }
        seen.add(p.id);
        if (typeof p.title !== 'string' || !p.title.trim() || p.title.length > 180) {
          errors.push(`projects[${idx}].title must be non-empty text (max 180 chars).`);
          return;
        }
        if (typeof p.category !== 'string' || !p.category.trim() || p.category.length > 80) {
          errors.push(`projects[${idx}].category must be non-empty text (max 80 chars).`);
          return;
        }
        const projectTextCaps = {
          shortDescription: 500,
          fullBrief: 4000,
          clientLabel: 120,
          yearLabel: 40,
          deliverables: 240,
        } as const;
        for (const strKey of [
          'shortDescription',
          'fullBrief',
          'clientLabel',
          'yearLabel',
          'deliverables',
        ] as const) {
          const val = p[strKey];
          if (typeof val !== 'string') {
            errors.push(`projects[${idx}].${strKey} must be text.`);
            return;
          }
          if (val.length > projectTextCaps[strKey]) {
            errors.push(
              `projects[${idx}].${strKey} exceeds maximum length (${projectTextCaps[strKey]} characters).`
            );
            return;
          }
        }

        const imgCheck = validateMediaOrDocumentRef(
          p.imageUrl ?? '',
          `projects[${idx}].imageUrl`,
          { allowEmpty: true, allowLocalAssetPath: true, referencedMediaIds }
        );
        if (!imgCheck.ok) {
          errors.push(imgCheck.error!);
          return;
        }

        let galleryImages: string[] | undefined;
        if (p.galleryImages !== undefined) {
          if (!Array.isArray(p.galleryImages) || p.galleryImages.length > 12) {
            errors.push(`projects[${idx}].galleryImages must be an array (max 12 items).`);
            return;
          }
          galleryImages = [];
          for (let gIdx = 0; gIdx < p.galleryImages.length; gIdx++) {
            const gCheck = validateMediaOrDocumentRef(
              p.galleryImages[gIdx],
              `projects[${idx}].galleryImages[${gIdx}]`,
              { allowEmpty: false, allowLocalAssetPath: true, referencedMediaIds }
            );
            if (!gCheck.ok) {
              errors.push(gCheck.error!);
              return;
            }
            galleryImages.push(gCheck.value);
          }
        }

        const toolsRes = validateStringArrayField(
          p.tools,
          `projects[${idx}].tools`,
          15,
          60
        );
        if (!toolsRes.ok) {
          errors.push(toolsRes.error!);
          return;
        }

        let externalUrl: string | undefined;
        if (p.externalUrl !== undefined) {
          if (typeof p.externalUrl !== 'string') {
            errors.push(`projects[${idx}].externalUrl must be text.`);
            return;
          }
          if (p.externalUrl.trim()) {
            const safeExt = getSafeExternalUrl(p.externalUrl);
            if (!safeExt) {
              errors.push(`projects[${idx}].externalUrl must be a valid http(s) URL.`);
              return;
            }
            if (safeExt.length > MAX_PERSISTED_URL_LENGTH) {
              errors.push(
                `projects[${idx}].externalUrl exceeds maximum persisted URL length (${MAX_PERSISTED_URL_LENGTH} characters).`
              );
              return;
            }
            externalUrl = safeExt;
          } else {
            externalUrl = '';
          }
        }

        if (
          p.thumbnailMode !== undefined &&
          (typeof p.thumbnailMode !== 'string' || !VALID_THUMBNAIL_MODES.has(p.thumbnailMode))
        ) {
          errors.push(`projects[${idx}].thumbnailMode must be "single" or "collage".`);
          return;
        }
        if (
          p.thumbnailRatio !== undefined &&
          (typeof p.thumbnailRatio !== 'string' || !VALID_THUMBNAIL_RATIOS.has(p.thumbnailRatio))
        ) {
          errors.push(`projects[${idx}].thumbnailRatio is invalid.`);
          return;
        }
        if (p.featured !== undefined && typeof p.featured !== 'boolean') {
          errors.push(`projects[${idx}].featured must be boolean.`);
          return;
        }
        if (
          p.sortOrder !== undefined &&
          (typeof p.sortOrder !== 'number' || !Number.isFinite(p.sortOrder))
        ) {
          errors.push(`projects[${idx}].sortOrder must be a finite number.`);
          return;
        }
        if (p.slug !== undefined) {
          if (
            typeof p.slug !== 'string' ||
            p.slug.length > 160 ||
            (p.slug.length > 0 && !SLUG_RE.test(p.slug))
          ) {
            errors.push(`projects[${idx}].slug must be a valid lowercase slug (max 160 chars).`);
            return;
          }
        }

        out.push({
          id: p.id,
          ...(typeof p.slug === 'string' ? { slug: p.slug } : {}),
          title: p.title,
          category: p.category as PortfolioSiteData['projects'][number]['category'],
          shortDescription: p.shortDescription as string,
          fullBrief: p.fullBrief as string,
          clientLabel: p.clientLabel as string,
          yearLabel: p.yearLabel as string,
          deliverables: p.deliverables as string,
          ...(p.tools !== undefined ? { tools: toolsRes.value } : {}),
          imageUrl: imgCheck.value,
          ...(galleryImages !== undefined ? { galleryImages } : {}),
          ...(p.thumbnailMode !== undefined
            ? { thumbnailMode: p.thumbnailMode as 'single' | 'collage' }
            : {}),
          ...(p.thumbnailRatio !== undefined
            ? {
                thumbnailRatio: p.thumbnailRatio as PortfolioSiteData['projects'][number]['thumbnailRatio'],
              }
            : {}),
          ...(externalUrl !== undefined ? { externalUrl } : {}),
          ...(p.featured !== undefined ? { featured: p.featured } : {}),
          ...(p.sortOrder !== undefined ? { sortOrder: p.sortOrder } : {}),
        });
      });
      projects = out;
    }
  }

  // services
  let services = DEFAULT_SITE_DATA.services.map((s) => ({ ...s }));
  if (sanitizedRaw.services !== undefined) {
    if (!Array.isArray(sanitizedRaw.services)) {
      errors.push('services must be an array.');
    } else if (sanitizedRaw.services.length > 25) {
      errors.push('services cannot exceed 25 items.');
    } else {
      const seen = new Set<string>();
      const out: PortfolioSiteData['services'] = [];
      sanitizedRaw.services.forEach((s, idx) => {
        if (!isPlainRecord(s)) {
          errors.push(`services[${idx}] must be an object.`);
          return;
        }
        if (typeof s.id !== 'string' || !s.id.trim()) {
          errors.push(`services[${idx}].id is required.`);
          return;
        }
        if (seen.has(s.id)) {
          errors.push(`Duplicate service ID "${s.id}" at services[${idx}].`);
          return;
        }
        seen.add(s.id);
        for (const k of ['title', 'category', 'description', 'deliverables', 'timelineNote'] as const) {
          if (typeof s[k] !== 'string') {
            errors.push(`services[${idx}].${k} must be text.`);
            return;
          }
        }
        out.push({
          id: s.id,
          title: s.title as string,
          category: s.category as string,
          description: s.description as string,
          deliverables: s.deliverables as string,
          timelineNote: s.timelineNote as string,
        });
      });
      services = out;
    }
  }

  // learningTracks
  let learningTracks = DEFAULT_SITE_DATA.learningTracks.map((t) => ({
    ...t,
    focusAreas: [...t.focusAreas],
  }));
  if (sanitizedRaw.learningTracks !== undefined) {
    if (!Array.isArray(sanitizedRaw.learningTracks)) {
      errors.push('learningTracks must be an array.');
    } else if (sanitizedRaw.learningTracks.length > 15) {
      errors.push('learningTracks cannot exceed 15 items.');
    } else {
      const seen = new Set<string>();
      const out: PortfolioSiteData['learningTracks'] = [];
      sanitizedRaw.learningTracks.forEach((t, idx) => {
        if (!isPlainRecord(t)) {
          errors.push(`learningTracks[${idx}] must be an object.`);
          return;
        }
        if (typeof t.id !== 'string' || !t.id.trim()) {
          errors.push(`learningTracks[${idx}].id is required.`);
          return;
        }
        if (seen.has(t.id)) {
          errors.push(`Duplicate learningTrack ID "${t.id}" at learningTracks[${idx}].`);
          return;
        }
        seen.add(t.id);
        if (
          typeof t.title !== 'string' ||
          typeof t.shortDescription !== 'string' ||
          typeof t.studyNotes !== 'string'
        ) {
          errors.push(`learningTracks[${idx}] has invalid text fields.`);
          return;
        }
        const focusRes = validateStringArrayField(
          t.focusAreas,
          `learningTracks[${idx}].focusAreas`,
          20,
          300
        );
        if (!focusRes.ok) {
          errors.push(focusRes.error!);
          return;
        }
        out.push({
          id: t.id,
          title: t.title,
          shortDescription: t.shortDescription,
          focusAreas: focusRes.value,
          studyNotes: t.studyNotes,
        });
      });
      learningTracks = out;
    }
  } else {
    warnings.push('Applied default tracks for missing legacy "learningTracks" list.');
  }

  // articles (legacy siteData.articles)
  let articles = DEFAULT_SITE_DATA.articles.map((a) => ({ ...a, content: [...a.content] }));
  if (sanitizedRaw.articles !== undefined) {
    if (!Array.isArray(sanitizedRaw.articles)) {
      errors.push('articles must be an array.');
    } else if (sanitizedRaw.articles.length > 50) {
      errors.push('articles cannot exceed 50 items.');
    } else {
      const seen = new Set<string>();
      const out: PortfolioSiteData['articles'] = [];
      sanitizedRaw.articles.forEach((a, idx) => {
        if (!isPlainRecord(a)) {
          errors.push(`articles[${idx}] must be an object.`);
          return;
        }
        if (typeof a.id !== 'string' || !a.id.trim()) {
          errors.push(`articles[${idx}].id is required.`);
          return;
        }
        if (seen.has(a.id)) {
          errors.push(`Duplicate article ID "${a.id}" at articles[${idx}].`);
          return;
        }
        seen.add(a.id);
        for (const k of ['title', 'category', 'excerpt', 'readTime'] as const) {
          if (typeof a[k] !== 'string') {
            errors.push(`articles[${idx}].${k} must be text.`);
            return;
          }
        }
        if (!isValidOptionalDisplayDate(a.publishedDate)) {
          errors.push(`articles[${idx}].publishedDate is invalid.`);
          return;
        }
        const imgCheck = validateMediaOrDocumentRef(
          a.imageUrl ?? '',
          `articles[${idx}].imageUrl`,
          { allowEmpty: true, allowLocalAssetPath: true, referencedMediaIds }
        );
        if (!imgCheck.ok) {
          errors.push(imgCheck.error!);
          return;
        }
        const contentRes = validateStringArrayField(
          a.content,
          `articles[${idx}].content`,
          100,
          10000
        );
        if (!contentRes.ok) {
          errors.push(contentRes.error!);
          return;
        }
        out.push({
          id: a.id,
          title: a.title as string,
          category: a.category as PortfolioSiteData['articles'][number]['category'],
          excerpt: a.excerpt as string,
          publishedDate: a.publishedDate as string,
          readTime: a.readTime as string,
          imageUrl: imgCheck.value,
          content: contentRes.value,
        });
      });
      articles = out;
    }
  }

  // skills
  let skills = DEFAULT_SITE_DATA.skills.map((s) => ({ ...s }));
  if (sanitizedRaw.skills !== undefined) {
    if (!Array.isArray(sanitizedRaw.skills)) {
      errors.push('skills must be an array.');
    } else if (sanitizedRaw.skills.length > 30) {
      errors.push('skills cannot exceed 30 items.');
    } else {
      const seen = new Set<string>();
      const out: PortfolioSiteData['skills'] = [];
      sanitizedRaw.skills.forEach((s, idx) => {
        if (!isPlainRecord(s)) {
          errors.push(`skills[${idx}] must be an object.`);
          return;
        }
        if (typeof s.id !== 'string' || !s.id.trim()) {
          errors.push(`skills[${idx}].id is required.`);
          return;
        }
        if (seen.has(s.id)) {
          errors.push(`Duplicate skill ID "${s.id}" at skills[${idx}].`);
          return;
        }
        seen.add(s.id);
        for (const k of ['code', 'name', 'focus'] as const) {
          if (typeof s[k] !== 'string') {
            errors.push(`skills[${idx}].${k} must be text.`);
            return;
          }
        }
        out.push({
          id: s.id,
          code: s.code as string,
          name: s.name as string,
          focus: s.focus as string,
        });
      });
      skills = out;
    }
  }

  // customPages
  let customPages: PortfolioSiteData['customPages'] = [];
  if (sanitizedRaw.customPages !== undefined) {
    if (!Array.isArray(sanitizedRaw.customPages)) {
      errors.push('customPages must be an array.');
    } else if (sanitizedRaw.customPages.length > 20) {
      errors.push('customPages cannot exceed 20 pages.');
    } else {
      const seenPages = new Set<string>();
      const out: PortfolioSiteData['customPages'] = [];
      sanitizedRaw.customPages.forEach((pg, idx) => {
        if (!isPlainRecord(pg)) {
          errors.push(`customPages[${idx}] must be an object.`);
          return;
        }
        if (typeof pg.id !== 'string' || !pg.id.trim()) {
          errors.push(`customPages[${idx}].id is required.`);
          return;
        }
        if (seenPages.has(pg.id)) {
          errors.push(`Duplicate custom page ID "${pg.id}" at customPages[${idx}].`);
          return;
        }
        seenPages.add(pg.id);
        for (const k of ['title', 'navLabel', 'subtitle'] as const) {
          if (typeof pg[k] !== 'string') {
            errors.push(`customPages[${idx}].${k} must be text.`);
            return;
          }
        }
        if (typeof pg.showInNav !== 'boolean') {
          errors.push(`customPages[${idx}].showInNav must be boolean.`);
          return;
        }
        const bannerCheck = validateMediaOrDocumentRef(
          pg.bannerImage ?? '',
          `customPages[${idx}].bannerImage`,
          { allowEmpty: true, allowLocalAssetPath: true, referencedMediaIds }
        );
        if (!bannerCheck.ok) {
          errors.push(bannerCheck.error!);
          return;
        }
        if (!Array.isArray(pg.blocks) || pg.blocks.length > 30) {
          errors.push(`customPages[${idx}].blocks must be an array (max 30 blocks).`);
          return;
        }
        const seenBlocks = new Set<string>();
        const blocks: PortfolioSiteData['customPages'][number]['blocks'] = [];
        for (let bIdx = 0; bIdx < pg.blocks.length; bIdx++) {
          const blk = pg.blocks[bIdx];
          if (!isPlainRecord(blk)) {
            errors.push(`customPages[${idx}].blocks[${bIdx}] must be an object.`);
            return;
          }
          if (typeof blk.id !== 'string' || !blk.id.trim()) {
            errors.push(`customPages[${idx}].blocks[${bIdx}].id is required.`);
            return;
          }
          if (seenBlocks.has(blk.id)) {
            errors.push(`Duplicate block ID "${blk.id}" in customPages[${idx}].`);
            return;
          }
          seenBlocks.add(blk.id);
          if (typeof blk.heading !== 'string' || typeof blk.body !== 'string') {
            errors.push(`customPages[${idx}].blocks[${bIdx}] requires string heading and body.`);
            return;
          }
          const blkImg = validateMediaOrDocumentRef(
            blk.imageUrl ?? '',
            `customPages[${idx}].blocks[${bIdx}].imageUrl`,
            { allowEmpty: true, allowLocalAssetPath: true, referencedMediaIds }
          );
          if (!blkImg.ok) {
            errors.push(blkImg.error!);
            return;
          }
          blocks.push({
            id: blk.id,
            heading: blk.heading,
            body: blk.body,
            imageUrl: blkImg.value,
          });
        }
        out.push({
          id: pg.id,
          title: pg.title as string,
          navLabel: pg.navLabel as string,
          subtitle: pg.subtitle as string,
          showInNav: pg.showInNav,
          bannerImage: bannerCheck.value,
          blocks,
        });
      });
      customPages = out;
    }
  } else {
    warnings.push('Applied empty customPages list for missing legacy field.');
  }

  // uploadedFiles
  let uploadedFiles: PortfolioSiteData['uploadedFiles'] = [];
  if (sanitizedRaw.uploadedFiles !== undefined) {
    if (!Array.isArray(sanitizedRaw.uploadedFiles)) {
      errors.push('uploadedFiles must be an array.');
    } else if (sanitizedRaw.uploadedFiles.length > 40) {
      errors.push('uploadedFiles cannot exceed 40 files.');
    } else {
      const seenIds = new Set<string>();
      const seenNames = new Set<string>();
      const out: PortfolioSiteData['uploadedFiles'] = [];
      sanitizedRaw.uploadedFiles.forEach((f, idx) => {
        if (!isPlainRecord(f)) {
          errors.push(`uploadedFiles[${idx}] must be an object.`);
          return;
        }
        if (typeof f.id !== 'string' || !f.id.trim()) {
          errors.push(`uploadedFiles[${idx}].id is required.`);
          return;
        }
        if (seenIds.has(f.id)) {
          errors.push(`Duplicate uploaded file ID "${f.id}" at uploadedFiles[${idx}].`);
          return;
        }
        seenIds.add(f.id);
        if (typeof f.name !== 'string' || !f.name.trim()) {
          errors.push(`uploadedFiles[${idx}].name is required.`);
          return;
        }
        const safeName = sanitizeFileName(f.name);
        if (safeName !== f.name.trim()) {
          warnings.push(`Sanitized filename in uploadedFiles[${idx}] to "${safeName}".`);
        }
        const lowerName = safeName.toLowerCase();
        if (seenNames.has(lowerName)) {
          warnings.push(`Duplicate filename "${safeName}" detected in uploadedFiles.`);
        }
        seenNames.add(lowerName);

        if (typeof f.category !== 'string' || typeof f.sizeLabel !== 'string') {
          errors.push(`uploadedFiles[${idx}] requires string category and sizeLabel.`);
          return;
        }
        if (!isValidOptionalDisplayDate(f.uploadedAt)) {
          errors.push(`uploadedFiles[${idx}].uploadedAt is invalid.`);
          return;
        }
        const dataCheck = validateMediaOrDocumentRef(
          f.dataUrl ?? '',
          `uploadedFiles[${idx}].dataUrl`,
          { allowEmpty: true, allowOfficeDocuments: true, referencedMediaIds }
        );
        if (!dataCheck.ok) {
          errors.push(dataCheck.error!);
          return;
        }
        out.push({
          id: f.id,
          name: safeName,
          category: f.category,
          sizeLabel: f.sizeLabel,
          uploadedAt: f.uploadedAt as string,
          dataUrl: dataCheck.value,
        });
      });
      uploadedFiles = out;
    }
  } else {
    warnings.push('Applied empty uploadedFiles list for missing legacy field.');
  }

  if (errors.length > 0) {
    return {
      ok: false,
      data: null,
      errors,
      warnings,
      referencedMediaIds: Array.from(referencedMediaIds),
      strippedPrivilegedKeys: Array.from(strippedPrivilegedSet),
    };
  }

  const normalized: PortfolioSiteData = {
    name: nameRes.value.trim(),
    tagline: taglineRes.value,
    heroBadge: heroBadgeRes.value,
    heroIntro: heroIntroRes.value,
    brandStatement: brandStatementRes.value,
    footerTagline: footerTaglineRes.value,
    portraitDataUrl,
    cvFileName,
    cvDataUrl,
    theme,
    sectionVisibility,
    highlights,
    projects,
    services,
    about,
    learningTracks,
    initiative,
    articles,
    skills,
    customPages,
    uploadedFiles,
    socials,
  };

  const dehydratedFirestoreBytes = measureDehydratedSiteDataUtf8Bytes(normalized);
  if (dehydratedFirestoreBytes > SAFE_FIRESTORE_DOC_BYTES) {
    return {
      ok: false,
      data: null,
      errors: [
        `Dehydrated site document (${dehydratedFirestoreBytes.toLocaleString()} UTF-8 bytes) exceeds Firestore's ${SAFE_FIRESTORE_DOC_BYTES.toLocaleString()}-byte safety ceiling (1 MiB hard limit). Reduce text content or item counts before importing/exporting.`,
      ],
      warnings,
      referencedMediaIds: Array.from(referencedMediaIds),
      strippedPrivilegedKeys: Array.from(strippedPrivilegedSet),
      dehydratedFirestoreBytes,
    };
  }

  return {
    ok: true,
    data: normalized,
    errors: [],
    warnings,
    referencedMediaIds: Array.from(referencedMediaIds),
    strippedPrivilegedKeys: Array.from(strippedPrivilegedSet),
    dehydratedFirestoreBytes,
  };
}

function hydrateSiteDataMediaFromAssetMap(
  siteData: PortfolioSiteData,
  assetsMap: Map<string, string>
): { hydrated: PortfolioSiteData; hydratedCount: number; missingIds: string[] } {
  let hydratedCount = 0;
  const missingSet = new Set<string>();

  const resolveField = (val: string | null): string | null => {
    if (!val) return null;
    const id = extractMediaId(val);
    if (!id) return val;
    const resolved = assetsMap.get(id);
    if (resolved) {
      hydratedCount++;
      return resolved;
    }
    missingSet.add(id);
    return val;
  };

  const resolveStrField = (val: string): string => {
    if (!val) return '';
    return resolveField(val) || val;
  };

  const hydrated: PortfolioSiteData = {
    ...siteData,
    portraitDataUrl: resolveField(siteData.portraitDataUrl),
    cvDataUrl: resolveField(siteData.cvDataUrl),
    initiative: {
      ...siteData.initiative,
      imageUrl: resolveStrField(siteData.initiative.imageUrl),
    },
    projects: siteData.projects.map((p) => ({
      ...p,
      imageUrl: resolveStrField(p.imageUrl),
      ...(Array.isArray(p.galleryImages)
        ? { galleryImages: p.galleryImages.map((g) => resolveStrField(g)) }
        : {}),
    })),
    articles: siteData.articles.map((a) => ({
      ...a,
      imageUrl: resolveStrField(a.imageUrl),
    })),
    customPages: siteData.customPages.map((pg) => ({
      ...pg,
      bannerImage: resolveStrField(pg.bannerImage),
      blocks: pg.blocks.map((blk) => ({
        ...blk,
        imageUrl: resolveStrField(blk.imageUrl),
      })),
    })),
    uploadedFiles: siteData.uploadedFiles.map((f) => ({
      ...f,
      dataUrl: resolveStrField(f.dataUrl),
    })),
  };

  return {
    hydrated,
    hydratedCount,
    missingIds: Array.from(missingSet),
  };
}

/**
 * Detects Format A (PortfolioSiteData) vs Format B (SiteBackupBundle v1) for ContentStudio import.
 * For SiteBackupBundle v1: enforces canonical SHA-256 verification and hydrates any embedded
 * siteData media:// assets without touching CMS collections.
 */
export async function detectAndValidateSiteImport(
  rawText: string
): Promise<DetectedSiteImportResult> {
  const parsedRes = parseBackupJsonSafely(rawText, MAX_BUNDLE_BACKUP_FILE_BYTES);
  if (!parsedRes.ok || !parsedRes.value) {
    return {
      ok: false,
      format: 'unknown',
      siteData: null,
      errors: [parsedRes.error || 'Invalid backup JSON.'],
      warnings: [],
      referencedMediaIds: [],
      missingMediaIds: [],
      hydratedMediaCount: 0,
      checksumVerified: false,
    };
  }

  const root = parsedRes.value;
  if ('backupVersion' in root) {
    if (root.backupVersion !== 1 || !isPlainRecord(root.payload)) {
      return {
        ok: false,
        format: 'site_backup_bundle',
        backupVersion: typeof root.backupVersion === 'number' ? root.backupVersion : undefined,
        siteData: null,
        errors: [
          `Unsupported SiteBackupBundle version (${String(root.backupVersion)}). Expected backupVersion: 1.`,
        ],
        warnings: [],
        referencedMediaIds: [],
        missingMediaIds: [],
        hydratedMediaCount: 0,
        checksumVerified: false,
      };
    }

    // Verify canonical SHA-256 payload integrity before accepting bundle siteData
    const checksumDetails = await computeSha256Details(JSON.stringify(root.payload));
    if (checksumDetails.algorithm === 'UNAVAILABLE') {
      return {
        ok: false,
        format: 'site_backup_bundle',
        backupVersion: 1,
        siteData: null,
        errors: [
          'WebCrypto SHA-256 is unavailable in this browser context; cannot verify Admin Backup Bundle integrity.',
        ],
        warnings: [],
        referencedMediaIds: [],
        missingMediaIds: [],
        hydratedMediaCount: 0,
        checksumVerified: false,
      };
    }
    if (typeof root.checksumSha256 !== 'string' || root.checksumSha256.length !== 64) {
      return {
        ok: false,
        format: 'site_backup_bundle',
        backupVersion: 1,
        siteData: null,
        errors: ['Admin Backup Bundle is missing a valid 64-character SHA-256 checksum.'],
        warnings: [],
        referencedMediaIds: [],
        missingMediaIds: [],
        hydratedMediaCount: 0,
        checksumVerified: false,
      };
    }
    if (root.checksumSha256 !== checksumDetails.hash) {
      return {
        ok: false,
        format: 'site_backup_bundle',
        backupVersion: 1,
        siteData: null,
        errors: [
          'SHA-256 payload integrity checksum mismatch — backup bundle may have been altered or corrupted.',
        ],
        warnings: [],
        referencedMediaIds: [],
        missingMediaIds: [],
        hydratedMediaCount: 0,
        checksumVerified: false,
      };
    }

    const siteRes = validateAndNormalizeSiteData(root.payload.siteData);
    if (!siteRes.ok || !siteRes.data) {
      return {
        ok: false,
        format: 'site_backup_bundle',
        backupVersion: 1,
        siteData: null,
        errors: siteRes.errors,
        warnings: siteRes.warnings,
        referencedMediaIds: siteRes.referencedMediaIds,
        missingMediaIds: [],
        hydratedMediaCount: 0,
        checksumVerified: true,
      };
    }

    // Validate and hydrate embedded mediaAssets required by siteData media:// references
    const siteReferencedSet = new Set(siteRes.referencedMediaIds);
    const verifiedSiteMediaMap = new Map<string, string>();
    const mediaErrors: string[] = [];
    let ignoredCmsMediaCount = 0;

    if (root.payload.mediaAssets !== undefined) {
      if (!isPlainRecord(root.payload.mediaAssets)) {
        mediaErrors.push('payload.mediaAssets must be a key-value map.');
      } else {
        for (const [k, v] of Object.entries(root.payload.mediaAssets)) {
          if (!siteReferencedSet.has(k)) {
            ignoredCmsMediaCount++;
            continue;
          }
          if (!isValidFirestoreDocIdStrict(k)) {
            mediaErrors.push(`Embedded media asset key "${k}" has invalid Firestore ID format.`);
            continue;
          }
          if (typeof v !== 'string' || v.length > MAX_MEDIA_DATA_URL_LENGTH) {
            mediaErrors.push(`Embedded media asset "${k}" is missing valid string content or exceeds size limits.`);
            continue;
          }
          const safeData = getSafeResourceDataUrl(v, { allowOfficeDocuments: true });
          if (!safeData) {
            mediaErrors.push(`Embedded media asset "${k}" failed MIME/signature validation.`);
            continue;
          }
          const expectedId = computeMediaId(safeData);
          if (k !== expectedId) {
            mediaErrors.push(
              `Embedded media asset key "${k}" does not match expected content ID "${expectedId}".`
            );
            continue;
          }
          verifiedSiteMediaMap.set(k, safeData);
        }
      }
    }

    if (mediaErrors.length > 0) {
      return {
        ok: false,
        format: 'site_backup_bundle',
        backupVersion: 1,
        siteData: null,
        errors: mediaErrors,
        warnings: siteRes.warnings,
        referencedMediaIds: siteRes.referencedMediaIds,
        missingMediaIds: [],
        hydratedMediaCount: 0,
        checksumVerified: true,
      };
    }

    const { hydrated, hydratedCount, missingIds } = hydrateSiteDataMediaFromAssetMap(
      siteRes.data,
      verifiedSiteMediaMap
    );

    const warnings = [
      'Verified SHA-256 Admin Backup Bundle (v1): extracted site configuration only (CMS collections untouched). Keep your original bundle file if you need full CMS recovery in Admin Dashboard -> Backup & Restore.',
      ...siteRes.warnings,
    ];
    if (hydratedCount > 0) {
      warnings.push(
        `Hydrated ${hydratedCount} embedded site media reference(s) from bundle mediaAssets.`
      );
    }
    if (ignoredCmsMediaCount > 0) {
      warnings.push(
        `${ignoredCmsMediaCount} additional CMS media asset(s) not referenced by siteData were skipped in Site Customizer.`
      );
    }
    if (missingIds.length > 0) {
      warnings.push(
        `External media dependency warning: ${missingIds.length} media:// reference(s) (${missingIds
          .slice(0, 3)
          .join(', ')}${missingIds.length > 3 ? '…' : ''}) are not embedded in this bundle's mediaAssets and require existing cloud portfolio_media documents (or a full media bundle via Admin Dashboard -> Backup & Restore).`
      );
    }

    return {
      ok: true,
      format: 'site_backup_bundle',
      backupVersion: 1,
      siteData: hydrated,
      errors: [],
      warnings,
      referencedMediaIds: siteRes.referencedMediaIds,
      missingMediaIds: missingIds,
      hydratedMediaCount: hydratedCount,
      checksumVerified: true,
    };
  }

  if (rawText.length > MAX_SITE_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      format: 'site_data',
      siteData: null,
      errors: [
        `Site backup exceeds ${Math.round(MAX_SITE_BACKUP_FILE_BYTES / (1024 * 1024))} MB limit.`,
      ],
      warnings: [],
      referencedMediaIds: [],
      missingMediaIds: [],
      hydratedMediaCount: 0,
      checksumVerified: false,
    };
  }

  const siteRes = validateAndNormalizeSiteData(root);
  const warnings = [...siteRes.warnings];
  if (siteRes.ok && siteRes.referencedMediaIds.length > 0) {
    warnings.push(
      `External media dependency warning: this site configuration references ${siteRes.referencedMediaIds.length} media:// pointer(s) without embedded mediaAssets. Keep your original Admin Backup Bundle and ensure those portfolio_media documents exist in cloud storage.`
    );
  }

  return {
    ok: siteRes.ok,
    format: 'site_data',
    siteData: siteRes.data,
    errors: siteRes.errors,
    warnings,
    referencedMediaIds: siteRes.referencedMediaIds,
    missingMediaIds: siteRes.referencedMediaIds,
    hydratedMediaCount: 0,
    checksumVerified: false,
  };
}

/**
 * Validates and sanitizes PortfolioSiteData prior to exporting from ContentStudioModal,
 * stripping internal owner/auth keys without silently omitting user content.
 */
export function prepareSafeSiteDataForExport(data: PortfolioSiteData): {
  ok: boolean;
  serialized?: string;
  bytes?: number;
  errors: string[];
} {
  const validated = validateAndNormalizeSiteData(data);
  if (!validated.ok || !validated.data) {
    return {
      ok: false,
      errors: validated.errors.length > 0 ? validated.errors : ['Site configuration failed export validation.'],
    };
  }

  const serialized = JSON.stringify(validated.data, null, 2);
  const bytes = new Blob([serialized]).size;
  if (bytes > MAX_SITE_BACKUP_FILE_BYTES) {
    const actualMb = (bytes / (1024 * 1024)).toFixed(2);
    const maxMb = (MAX_SITE_BACKUP_FILE_BYTES / (1024 * 1024)).toFixed(0);
    return {
      ok: false,
      errors: [
        `Export size (${actualMb} MB) exceeds the ${maxMb} MB safe backup ceiling (likely due to large embedded images or files in Projects/Files). Reduce embedded file sizes or use Admin Dashboard -> Backup & Restore.`,
      ],
    };
  }

  return { ok: true, serialized, bytes, errors: [] };
}
