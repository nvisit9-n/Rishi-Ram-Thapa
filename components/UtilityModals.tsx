import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileText, Trash2, Upload, X } from 'lucide-react';
import { readFileAsDataUrl, validateDocumentFile } from '../utils/fileHelpers';
import {
  getAnalyticsConsent,
  getAnalyticsRuntimeConfig,
  setAnalyticsConsent,
} from '../utils/analytics';

interface CvModalProps {
  isOpen: boolean;
  name: string;
  isOwner: boolean;
  cvFileName: string | null;
  cvDataUrl: string | null;
  onUploadCv: (fileName: string, dataUrl: string) => void;
  onRemoveCv: () => void;
  onClose: () => void;
}

export function CvModal({
  isOpen,
  name,
  isOwner,
  cvFileName,
  cvDataUrl,
  onUploadCv,
  onRemoveCv,
  onClose,
}: CvModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setUploadError(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const check = await validateDocumentFile(file, { allowRasterImages: false });
      if (!check.valid) {
        setUploadError(check.error || 'Unsupported CV file.');
        return;
      }
      const dataUrl = await readFileAsDataUrl(file);
      onUploadCv(check.sanitizedName, dataUrl);
    } catch {
      setUploadError('Unable to read the selected CV file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <h2 id="cv-modal-title" className="text-base font-bold text-[#0B1933] dark:text-white">
            Curriculum Vitae — {name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CV dialog"
            className="inline-flex items-center justify-center w-9 h-9 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {cvDataUrl && cvFileName ? (
            <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-5 h-5 text-[#1769E8] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0B1933] dark:text-white truncate">
                    {cvFileName}
                  </div>
                  <div className="text-xs text-[#64748B] dark:text-slate-400">
                    Ready for download
                  </div>
                </div>
              </div>

              {isOwner && (
                <button
                  type="button"
                  onClick={onRemoveCv}
                  aria-label="Remove uploaded CV"
                  className="p-2 text-[#64748B] hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            <div className="p-5 bg-[#F5F7FB] dark:bg-[#060E1F] border border-dashed border-[#E8EDF4] dark:border-slate-700 rounded-xl text-center space-y-2">
              <FileText className="w-6 h-6 text-[#1769E8] mx-auto" aria-hidden="true" />
              <div className="text-sm font-semibold text-[#0B1933] dark:text-white">
                {isOwner ? 'No CV File Attached Yet' : 'CV Will Be Available Soon'}
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                {isOwner
                  ? 'Upload your official PDF resume here so visitors can download your verified CV directly from the About page.'
                  : `The latest verified Curriculum Vitae for ${name} has not been published yet. Please check back later or reach out via the contact page.`}
              </p>
            </div>
          )}

          {uploadError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {uploadError}
            </p>
          )}

          {isOwner && (
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            {isOwner && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[#1769E8] rounded-lg transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-[#1769E8]" aria-hidden="true" />
                <span>{cvDataUrl ? 'Replace CV File' : 'Upload CV PDF'}</span>
              </button>
            )}

            {cvDataUrl && cvFileName && (
              <a
                href={cvDataUrl}
                download={cvFileName}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[#1769E8] hover:bg-[#1356C2] rounded-lg transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download CV</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface InfoModalProps {
  mode: 'privacy' | 'sitemap' | null;
  name: string;
  onClose: () => void;
}

export function InfoModal({ mode, name, onClose }: InfoModalProps) {
  const [analyticsConsent, setConsentState] = useState<'granted' | 'denied'>(() =>
    getAnalyticsConsent()
  );
  const analyticsCfg = getAnalyticsRuntimeConfig();

  useEffect(() => {
    if (!mode) return;
    setConsentState(getAnalyticsConsent());
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mode, onClose]);

  if (!mode) return null;

  const handleToggleConsent = () => {
    const next = analyticsConsent === 'granted' ? 'denied' : 'granted';
    setAnalyticsConsent(next);
    setConsentState(next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800">
          <h2 id="info-modal-title" className="text-base font-bold text-[#0B1933] dark:text-white">
            {mode === 'privacy' ? 'Privacy Policy & Analytics' : 'Website Sitemap'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-9 h-9 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 text-sm text-[#64748B] dark:text-slate-300 leading-relaxed space-y-3">
          {mode === 'privacy' ? (
            <>
              <p>
                This personal platform for <strong className="text-[#0B1933] dark:text-white">{name}</strong> does
                not run third-party advertising networks or sell visitor data.
              </p>
              <p>
                Public visitors browse all portfolio, knowledge, and quiz resources in read-only mode. Content updates, theme changes, and media uploads are restricted strictly to the verified site owner via Google authentication and Firebase security rules.
              </p>
              <p>
                Inquiries submitted through the contact page are delivered directly to the site owner’s private Firestore inbox for response.
              </p>
              <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#0B1933] dark:text-white">
                      Anonymous Audience Analytics (GA4)
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-slate-400">
                      {analyticsCfg.ga4ScriptConfigured
                        ? analyticsCfg.doNotTrack
                          ? 'Browser Do-Not-Track signal respected (tracking paused).'
                          : `Optional aggregated traffic telemetry (${analyticsConsent === 'granted' ? 'Enabled' : 'Opted Out'}).`
                        : 'Not currently active on this environment.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleConsent}
                    className="px-3 py-1.5 text-xs font-semibold border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[#1769E8] text-[#0B1933] dark:text-white shrink-0"
                  >
                    {analyticsConsent === 'granted' ? 'Opt Out' : 'Allow Analytics'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { label: 'Home & Overview', to: '/' },
                { label: 'About Me & CV', to: '/about' },
                { label: 'Learning Hub', to: '/learning' },
                { label: 'Creative Portfolio', to: '/portfolio' },
                { label: 'Insights & Perspectives', to: '/insights' },
                { label: 'Loksewa Preparation', to: '/loksewa' },
                { label: 'NRB & Banking', to: '/nrb' },
                { label: 'Knowledge Hub', to: '/knowledge' },
                { label: 'Blog & Publications', to: '/blog' },
                { label: 'Study Resources', to: '/resources' },
                { label: 'MCQ Practice', to: '/quiz' },
                { label: 'Contact', to: '/contact' },
              ].map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    onClick={onClose}
                    className="font-medium text-[#1769E8] hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
