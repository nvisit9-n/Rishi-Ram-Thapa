import { StudyResource } from '../data/knowledgeDefaults';

export interface ResourceDownloadResult {
  ok: boolean;
  message?: string;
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
      const link = document.createElement('a');
      link.href = item.mediaRef;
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
    ref.startsWith('data:image/') ||
    /\.(png|jpe?g|webp|gif|svg)$/i.test(file) ||
    /\.(png|jpe?g|webp|gif|svg)$/i.test(ref)
  ) {
    return 'image';
  }
  if (ref.startsWith('http://') || ref.startsWith('https://')) {
    return 'external';
  }
  return 'text';
}
