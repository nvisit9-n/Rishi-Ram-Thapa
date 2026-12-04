import { StudyResource } from '../data/knowledgeDefaults';
import { getSafeExternalUrl } from './url';

export interface ResourceDownloadResult {
  ok: boolean;
  message?: string;
}

function getSafeDownloadHref(ref: string): string {
  const trimmed = ref.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:application/pdf;') ||
    lower.startsWith('data:text/plain;') ||
    lower.startsWith('data:image/png;') ||
    lower.startsWith('data:image/jpeg;') ||
    lower.startsWith('data:image/webp;')
  ) {
    return trimmed;
  }
  return getSafeExternalUrl(trimmed);
}

export function triggerStudyResourceDownload(item: StudyResource): ResourceDownloadResult {
  try {
    if (item.mediaRef && item.mediaRef.startsWith('media://')) {
      return {
        ok: false,
        message: 'This file is still syncing from storage. Please try again in a moment.',
      };
    }

    if (item.mediaRef) {
      const safeHref = getSafeDownloadHref(item.mediaRef);
      if (!safeHref) {
        return {
          ok: false,
          message: 'This resource link has an unsupported format.',
        };
      }
      const link = document.createElement('a');
      link.href = safeHref;
      link.download = item.fileName || `${item.title}.pdf`;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return { ok: true };
    }

    // Generate clean downloadable summary file for text study sheets without binary attachment
    const textContent = `${item.title}\nCategory: ${item.category} (${item.subjectArea})\nUpdated: ${item.uploadedAt}\n\n${item.description}\n\nSource: rishiramthapa.com.np`;
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = item.fileName || `${item.id}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'Unable to start the download. Please check your browser download settings.',
    };
  }
}

export function getResourcePreviewKind(item: StudyResource): 'pdf' | 'image' | 'text' | 'external' {
  const ref = (item.mediaRef || '').toLowerCase();
  const file = (item.fileName || '').toLowerCase();
  if (ref.startsWith('data:application/pdf') || file.endsWith('.pdf') || ref.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    ref.startsWith('data:image/png') ||
    ref.startsWith('data:image/jpeg') ||
    ref.startsWith('data:image/webp') ||
    /\.(png|jpe?g|webp|gif)$/i.test(file) ||
    /\.(png|jpe?g|webp|gif)$/i.test(ref)
  ) {
    return 'image';
  }
  if (ref.startsWith('http://') || ref.startsWith('https://')) {
    return 'external';
  }
  return 'text';
}

