export interface FileValidationResult {
  valid: boolean;
  error?: string;
  sanitizedName: string;
}

const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB raw pre-canvas limit

const ALLOWED_DOC_EXTENSIONS = new Set(['pdf', 'txt', 'doc', 'docx']);
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '',
]);
const MAX_DOC_BYTES = 640 * 1024; // Fits safely inside Firestore 900 KB base64 ceiling

export function sanitizeFileName(rawName: string): string {
  const base = (rawName || 'file')
    .replace(/[/\\]/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  return base.slice(0, 160) || 'file';
}

function getFileExtension(name: string): string {
  const clean = sanitizeFileName(name);
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx + 1).toLowerCase() : '';
}

async function readMagicBytes(file: File, length = 16): Promise<Uint8Array> {
  const buffer = await file.slice(0, length).arrayBuffer();
  return new Uint8Array(buffer);
}

function matchesBytes(bytes: Uint8Array, sig: number[]): boolean {
  if (bytes.length < sig.length) return false;
  return sig.every((b, idx) => bytes[idx] === b);
}

function matchesAscii(bytes: Uint8Array, text: string, offset = 0): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Validates an uploaded image using extension, MIME allowlist, size limit,
 * and binary magic-byte header verification. Explicitly blocks SVG and disguised scripts.
 */
export async function validateImageFile(file: File): Promise<FileValidationResult> {
  const sanitizedName = sanitizeFileName(file.name);
  const ext = getFileExtension(sanitizedName);

  if (file.type === 'image/svg+xml' || ext === 'svg') {
    return {
      valid: false,
      sanitizedName,
      error: 'SVG files are blocked for security. Upload PNG, JPG, or WebP images only.',
    };
  }

  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext) || !ALLOWED_IMAGE_MIMES.has(file.type)) {
    return {
      valid: false,
      sanitizedName,
      error: 'Unsupported image format. Please choose a valid PNG, JPEG, or WebP file.',
    };
  }

  if (file.size <= 0 || file.size > MAX_RAW_IMAGE_BYTES) {
    return {
      valid: false,
      sanitizedName,
      error: 'Image size must be between 1 byte and 12 MB.',
    };
  }

  const header = await readMagicBytes(file, 16);
  const isPng = matchesBytes(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isJpeg = matchesBytes(header, [0xff, 0xd8, 0xff]);
  const isWebp = matchesAscii(header, 'RIFF', 0) && matchesAscii(header, 'WEBP', 8);

  if (
    (file.type === 'image/png' && !isPng) ||
    (file.type === 'image/jpeg' && !isJpeg) ||
    (file.type === 'image/webp' && !isWebp)
  ) {
    return {
      valid: false,
      sanitizedName,
      error: 'File content signature does not match its declared image type.',
    };
  }

  return { valid: true, sanitizedName };
}

/**
 * Validates study document / CV uploads (PDF, TXT, DOC, DOCX, or raster image for resources)
 * against size ceilings, extension/MIME rules, and binary header signatures.
 */
export async function validateDocumentFile(
  file: File,
  options: { allowRasterImages?: boolean; maxBytes?: number } = {}
): Promise<FileValidationResult> {
  const sanitizedName = sanitizeFileName(file.name);
  const ext = getFileExtension(sanitizedName);
  const maxBytes = options.maxBytes ?? MAX_DOC_BYTES;

  if (file.type === 'image/svg+xml' || ext === 'svg' || ext === 'html' || ext === 'htm' || ext === 'js') {
    return {
      valid: false,
      sanitizedName,
      error: 'Executable or active web file types (.svg, .html, .js) are not permitted.',
    };
  }

  if (options.allowRasterImages && ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    const imgCheck = await validateImageFile(file);
    if (!imgCheck.valid) return imgCheck;
    if (file.size > maxBytes) {
      return {
        valid: false,
        sanitizedName,
        error: `File exceeds the ${formatFileSize(maxBytes)} upload limit.`,
      };
    }
    return imgCheck;
  }

  if (!ALLOWED_DOC_EXTENSIONS.has(ext) || !ALLOWED_DOC_MIMES.has(file.type)) {
    return {
      valid: false,
      sanitizedName,
      error: 'Unsupported document type. Allowed formats: PDF, DOCX, DOC, TXT.',
    };
  }

  if (file.size <= 0 || file.size > maxBytes) {
    return {
      valid: false,
      sanitizedName,
      error: `Document must be under ${formatFileSize(maxBytes)} for cloud storage.`,
    };
  }

  const header = await readMagicBytes(file, 16);
  if (ext === 'pdf') {
    if (!matchesAscii(header, '%PDF-', 0)) {
      return {
        valid: false,
        sanitizedName,
        error: 'Invalid PDF header signature.',
      };
    }
  } else if (ext === 'docx') {
    if (!matchesBytes(header, [0x50, 0x4b, 0x03, 0x04])) {
      return {
        valid: false,
        sanitizedName,
        error: 'Invalid DOCX archive signature.',
      };
    }
  } else if (ext === 'doc') {
    if (!matchesBytes(header, [0xd0, 0xcf, 0x11, 0xe0])) {
      return {
        valid: false,
        sanitizedName,
        error: 'Invalid DOC compound file signature.',
      };
    }
  } else if (ext === 'txt') {
    const sample = await file.slice(0, 4096).text();
    if (/<\s*(script|svg|iframe|object|embed)\b/i.test(sample)) {
      return {
        valid: false,
        sanitizedName,
        error: 'Plain text upload cannot contain embedded HTML or script tags.',
      };
    }
  }

  return { valid: true, sanitizedName };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export async function processUploadedImage(
  file: File,
  maxDimension = 1080,
  quality = 0.8
): Promise<string> {
  const check = await validateImageFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid image upload.');
  }

  const rawUrl = await readFileAsDataUrl(file);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      if (
        width <= maxDimension &&
        height <= maxDimension &&
        file.size < 110 * 1024 &&
        (file.type === 'image/webp' || file.type === 'image/jpeg')
      ) {
        resolve(rawUrl);
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Browser image canvas unavailable.'));
        return;
      }

      if (file.type !== 'image/png') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      let result = canvas.toDataURL('image/webp', quality);
      if (!result.startsWith('data:image/webp')) {
        const fallbackType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        result = canvas.toDataURL(fallbackType, quality);
      }

      if (result.length > 220000) {
        const lower = canvas.toDataURL('image/webp', 0.68);
        result = lower.startsWith('data:image/webp')
          ? lower
          : canvas.toDataURL('image/jpeg', 0.72);
      }
      resolve(result);
    };
    img.onerror = () => reject(new Error('Image decoding failed. Upload a valid PNG, JPEG, or WebP file.'));
    img.src = rawUrl;
  });
}

export const formatBytes = formatFileSize;

export async function fileToLightweightDataUrl(file: File): Promise<string> {
  return processUploadedImage(file);
}
