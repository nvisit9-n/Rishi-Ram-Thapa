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
  maxDimension = 1200,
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
      if (width <= maxDimension && height <= maxDimension && file.size < 220 * 1024) {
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

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      let result = canvas.toDataURL(outputType, quality);

      if (result.length > 290000) {
        const jpegCanvas = document.createElement('canvas');
        jpegCanvas.width = targetWidth;
        jpegCanvas.height = targetHeight;
        const jCtx = jpegCanvas.getContext('2d');
        if (jCtx) {
          jCtx.fillStyle = '#FFFFFF';
          jCtx.fillRect(0, 0, targetWidth, targetHeight);
          jCtx.drawImage(img, 0, 0, targetWidth, targetHeight);
          result = jpegCanvas.toDataURL('image/jpeg', 0.8);
          if (result.length > 290000) {
            result = jpegCanvas.toDataURL('image/jpeg', 0.68);
          }
        }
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
