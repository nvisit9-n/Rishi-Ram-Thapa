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
  const rawUrl = await readFileAsDataUrl(file);
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return rawUrl;
  }

  return new Promise((resolve) => {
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
        resolve(rawUrl);
        return;
      }

      if (file.type !== 'image/png') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      // Prefer WebP for 35-55% smaller payloads while preserving crispness (transparent PNG supported too)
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
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

export const formatBytes = formatFileSize;

export async function fileToLightweightDataUrl(file: File): Promise<string> {
  return processUploadedImage(file);
}
