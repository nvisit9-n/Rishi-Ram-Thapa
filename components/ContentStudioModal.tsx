import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  ImagePlus,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  ARTICLE_CATEGORIES,
  ArticleCategory,
  ArticleItem,
  BEHANCE_RISHI_PROJECTS,
  BODY_FONT_OPTIONS,
  BodyFontOption,
  COLOR_PALETTE_PRESETS,
  CustomPage,
  DEFAULT_SITE_DATA,
  DISPLAY_FONT_OPTIONS,
  DisplayFontOption,
  HeadingScaleOption,
  IMAGE_RATIO_VALUES,
  ImageRatioOption,
  PROJECT_CATEGORIES,
  PortfolioProject,
  PortfolioSiteData,
  ProjectCategory,
  RadiusOption,
  SectionVisibility,
  ServiceItem,
} from '../data/siteData';
import {
  formatFileSize,
  processUploadedImage,
  readFileAsDataUrl,
  validateDocumentFile,
  validateImageFile,
} from '../utils/fileHelpers';
import { CropShape, ImageEditorModal } from './ImageEditorModal';

export type EditorTab =
  | 'theme'
  | 'pages'
  | 'services'
  | 'projects'
  | 'articles'
  | 'identity'
  | 'files';

interface ContentStudioModalProps {
  isOpen: boolean;
  initialTab: EditorTab;
  data: PortfolioSiteData;
  onUpdate: (nextData: PortfolioSiteData) => void;
  onResetAll: () => void;
  onOpenCustomPage: (pageId: string) => void;
  onClose: () => void;
}

interface ImageEditorTarget {
  title: string;
  imageUrl: string | null;
  aspectRatio: number;
  shape: CropShape;
  onSave: (croppedUrl: string) => void;
  onRemove?: () => void;
}

export function ContentStudioModal({
  isOpen,
  initialTab,
  data,
  onUpdate,
  onResetAll,
  onOpenCustomPage,
  onClose,
}: ContentStudioModalProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [importError, setImportError] = useState<string | null>(null);
  const [imageEditorTarget, setImageEditorTarget] = useState<ImageEditorTarget | null>(null);
  const [galleryUrlDrafts, setGalleryUrlDrafts] = useState<Record<string, string>>({});
  const [uploadingProjectGalleryId, setUploadingProjectGalleryId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);
  const resourceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
    setImportError(null);
    setImageEditorTarget(null);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !imageEditorTarget) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose, imageEditorTarget]);

  if (!isOpen) return null;

  const inputClass =
    'w-full px-3 py-2 text-sm text-[#0B1933] dark:text-white bg-white dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-700 rounded-lg focus:outline-none focus:border-[var(--brand-accent)]';
  const labelClass = 'block text-xs font-medium text-[#64748B] dark:text-slate-400 mb-1';

  const handleImagePickAndZoom = async (
    event: ChangeEvent<HTMLInputElement>,
    config: Omit<ImageEditorTarget, 'imageUrl'>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const check = await validateImageFile(file);
      if (!check.valid) {
        setImportError(check.error || 'Unsupported image file.');
        return;
      }
      const rawDataUrl = await readFileAsDataUrl(file);
      setImageEditorTarget({
        ...config,
        imageUrl: rawDataUrl,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to read selected image.');
    } finally {
      event.target.value = '';
    }
  };

  const handleAddService = () => {
    const nextService: ServiceItem = {
      id: `srv-${Date.now()}`,
      title: 'New Design or Consulting Service',
      category: 'Design Service',
      description: 'Describe what this service delivers and who it helps.',
      deliverables: 'Primary Deliverable · Supporting Assets',
      timelineNote: 'Custom Timeline',
    };
    onUpdate({ ...data, services: [...data.services, nextService] });
  };

  const handleAddProject = () => {
    const nextProject: PortfolioProject = {
      id: `proj-${Date.now()}`,
      title: 'New Portfolio Project',
      category: PROJECT_CATEGORIES[0],
      shortDescription: 'Brief overview of the creative objective and outcome.',
      fullBrief: 'Detailed case description, design thinking, and deliverables.',
      clientLabel: 'Client or Organization',
      yearLabel: '2026',
      deliverables: 'Logo · Layout · Guidelines',
      imageUrl: '/src/assets/images/work_brand_system_1795686586530.jpg',
      galleryImages: [],
      thumbnailMode: 'single',
    };
    onUpdate({ ...data, projects: [nextProject, ...data.projects] });
  };

  const handleAddMultipleProjectImages = async (
    event: ChangeEvent<HTMLInputElement>,
    projectIndex: number
  ) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    const proj = data.projects[projectIndex];
    if (!proj) return;

    setUploadingProjectGalleryId(proj.id);
    setImportError(null);
    try {
      const processedUrls: string[] = [];
      for (const file of files.slice(0, 12)) {
        try {
          const compressed = await processUploadedImage(file, 1280, 0.84);
          if (compressed) processedUrls.push(compressed);
        } catch (err) {
          setImportError(err instanceof Error ? err.message : `Skipped invalid file: ${file.name}`);
        }
      }

      if (processedUrls.length > 0) {
        const next = [...data.projects];
        const existingGallery = Array.isArray(proj.galleryImages) ? proj.galleryImages : [];

        if (!proj.imageUrl) {
          const [coverUrl, ...restUrls] = processedUrls;
          next[projectIndex] = {
            ...proj,
            imageUrl: coverUrl,
            galleryImages: [...existingGallery, ...restUrls].slice(0, 12),
          };
        } else {
          next[projectIndex] = {
            ...proj,
            galleryImages: [...existingGallery, ...processedUrls].slice(0, 12),
          };
        }
        onUpdate({ ...data, projects: next });
      }
    } finally {
      setUploadingProjectGalleryId(null);
      event.target.value = '';
    }
  };

  const handleAddArticle = () => {
    const nextArticle: ArticleItem = {
      id: `art-${Date.now()}`,
      title: 'New Article or Research Note',
      category: ARTICLE_CATEGORIES[0],
      excerpt: 'Short summary introducing the key insights of this piece.',
      publishedDate: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      readTime: '4 min read',
      imageUrl: '/src/assets/images/initiative_banking_tayari_1795687791531.jpg',
      content: [
        'Opening paragraph introducing the topic.',
        'Supporting points, examples, or research takeaways.',
      ],
    };
    onUpdate({ ...data, articles: [nextArticle, ...data.articles] });
  };

  const handleAddCustomPage = () => {
    const count = data.customPages.length + 1;
    const newPage: CustomPage = {
      id: `page-${Date.now()}`,
      title: `New Page ${count}`,
      navLabel: `Page ${count}`,
      subtitle: 'Add a concise subtitle introducing what this page covers.',
      showInNav: true,
      bannerImage: '',
      blocks: [
        {
          id: `blk-${Date.now()}`,
          heading: 'Section Heading',
          body: 'Write custom page prose, research notes, or service details here.',
          imageUrl: '',
        },
      ],
    };
    onUpdate({ ...data, customPages: [...data.customPages, newPage] });
  };

  const handleAddSkill = () => {
    onUpdate({
      ...data,
      skills: [
        ...data.skills,
        {
          id: `skill-${Date.now()}`,
          code: 'Nw',
          name: 'New Tool / Skill',
          focus: 'Specialty Area',
        },
      ],
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rishi-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.name) {
        setImportError('Invalid backup JSON file.');
        return;
      }
      onUpdate({ ...DEFAULT_SITE_DATA, ...parsed });
    } catch {
      setImportError('Could not parse backup file. Ensure it is valid JSON.');
    } finally {
      event.target.value = '';
    }
  };

  const handleCvUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const check = await validateDocumentFile(file, { allowRasterImages: false });
      if (!check.valid) {
        setImportError(check.error || 'Unsupported CV file.');
        return;
      }
      const url = await readFileAsDataUrl(file);
      onUpdate({ ...data, cvFileName: check.sanitizedName, cvDataUrl: url });
    } catch {
      setImportError('Unable to read CV file.');
    } finally {
      event.target.value = '';
    }
  };

  const handleResourceUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const check = await validateDocumentFile(file, { allowRasterImages: true });
      if (!check.valid) {
        setImportError(check.error || 'Unsupported file upload.');
        return;
      }
      const url = await readFileAsDataUrl(file);
      const ext = check.sanitizedName.split('.').pop()?.toUpperCase() || 'FILE';
      onUpdate({
        ...data,
        uploadedFiles: [
          ...data.uploadedFiles,
          {
            id: `file-${Date.now()}`,
            name: check.sanitizedName,
            category: ext,
            sizeLabel: formatFileSize(file.size),
            uploadedAt: new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }),
            dataUrl: url,
          },
        ],
      });
    } catch {
      setImportError('Unable to read uploaded resource file.');
    } finally {
      event.target.value = '';
    }
  };

  const tabs: { id: EditorTab; label: string }[] = [
    { id: 'theme', label: 'Colors & Typography' },
    { id: 'pages', label: `Pages (${data.customPages.length})` },
    { id: 'services', label: `Services (${data.services.length})` },
    { id: 'projects', label: `Projects (${data.projects.length})` },
    { id: 'articles', label: `Articles (${data.articles.length})` },
    { id: 'identity', label: 'Identity, About & Skills' },
    { id: 'files', label: `Files & Backup (${data.uploadedFiles.length})` },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8EDF4] dark:border-slate-800 shrink-0">
          <div>
            <h2
              id="studio-modal-title"
              className="text-base font-bold text-[#0B1933] dark:text-white"
            >
              Website Customizer Studio
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              All changes apply live and save automatically in your browser
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customizer studio"
            className="inline-flex items-center justify-center w-9 h-9 text-[#64748B] hover:text-[#0B1933] dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 bg-[#F5F7FB] dark:bg-[#060E1F] border-b border-[#E8EDF4] dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                  : 'text-[#64748B] dark:text-slate-300 hover:text-[#0B1933] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {importError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3"
            >
              <span>{importError}</span>
              <button
                type="button"
                onClick={() => setImportError(null)}
                className="underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
          {/* TAB 1: COLORS & TYPOGRAPHY */}
          {activeTab === 'theme' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white mb-3">
                  Curated Corporate Color Palettes
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {COLOR_PALETTE_PRESETS.map((preset) => {
                    const isSelected =
                      data.theme.primaryColor.toLowerCase() === preset.primaryColor.toLowerCase() &&
                      data.theme.accentColor.toLowerCase() === preset.accentColor.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          onUpdate({
                            ...data,
                            theme: {
                              ...data.theme,
                              primaryColor: preset.primaryColor,
                              accentColor: preset.accentColor,
                              softSurfaceColor: preset.softSurfaceColor,
                            },
                          })
                        }
                        className={`p-3 text-left rounded-xl border transition-colors flex items-center gap-3 ${
                          isSelected
                            ? 'border-[var(--brand-accent)] bg-[#F5F7FB] dark:bg-[#060E1F]'
                            : 'border-[#E8EDF4] dark:border-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="w-5 h-5 rounded-md border border-black/10"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span
                            className="w-5 h-5 rounded-md border border-black/10"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                          <span
                            className="w-5 h-5 rounded-md border border-black/10"
                            style={{ backgroundColor: preset.softSurfaceColor }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-[#0B1933] dark:text-white truncate">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Hex Color Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E8EDF4] dark:border-slate-800">
                <div>
                  <label className={labelClass}>Primary Navy / Heading Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={data.theme.primaryColor}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          theme: { ...data.theme, primaryColor: e.target.value },
                        })
                      }
                      className="w-10 h-10 rounded-lg border border-[#E8EDF4] cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={data.theme.primaryColor}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          theme: { ...data.theme, primaryColor: e.target.value },
                        })
                      }
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Accent Color (Buttons &amp; Highlights)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={data.theme.accentColor}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          theme: { ...data.theme, accentColor: e.target.value },
                        })
                      }
                      className="w-10 h-10 rounded-lg border border-[#E8EDF4] cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={data.theme.accentColor}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          theme: { ...data.theme, accentColor: e.target.value },
                        })
                      }
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Soft Section Background (Light Mode)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={data.theme.softSurfaceColor}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          theme: { ...data.theme, softSurfaceColor: e.target.value },
                        })
                      }
                      className="w-10 h-10 rounded-lg border border-[#E8EDF4] cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      value={data.theme.softSurfaceColor}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          theme: { ...data.theme, softSurfaceColor: e.target.value },
                        })
                      }
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>
              </div>

              {/* Font Family Pairings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E8EDF4] dark:border-slate-800">
                <div>
                  <label className={labelClass}>Display / Heading Font</label>
                  <select
                    value={data.theme.displayFont}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        theme: {
                          ...data.theme,
                          displayFont: e.target.value as DisplayFontOption,
                        },
                      })
                    }
                    className={inputClass}
                  >
                    {DISPLAY_FONT_OPTIONS.map((font) => (
                      <option key={font.value} value={font.value}>
                        {font.label} ({font.style})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Body Text Font</label>
                  <select
                    value={data.theme.bodyFont}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        theme: {
                          ...data.theme,
                          bodyFont: e.target.value as BodyFontOption,
                        },
                      })
                    }
                    className={inputClass}
                  >
                    {BODY_FONT_OPTIONS.map((font) => (
                      <option key={font.value} value={font.value}>
                        {font.label} ({font.style})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Typography Scale, Line Height & Radius */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[#E8EDF4] dark:border-slate-800">
                <div>
                  <label className={labelClass}>
                    Base Font Size ({data.theme.bodySizePx}px)
                  </label>
                  <input
                    type="range"
                    min={14}
                    max={18}
                    step={1}
                    value={data.theme.bodySizePx}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        theme: { ...data.theme, bodySizePx: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[var(--brand-accent)]"
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Body Line Height ({data.theme.lineHeight.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min={1.45}
                    max={1.85}
                    step={0.05}
                    value={data.theme.lineHeight}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        theme: { ...data.theme, lineHeight: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[var(--brand-accent)]"
                  />
                </div>

                <div>
                  <label className={labelClass}>Hero &amp; Heading Scale</label>
                  <select
                    value={data.theme.headingScale}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        theme: {
                          ...data.theme,
                          headingScale: e.target.value as HeadingScaleOption,
                        },
                      })
                    }
                    className={inputClass}
                  >
                    <option value="compact">Compact Corporate</option>
                    <option value="balanced">Balanced Editorial</option>
                    <option value="editorial">Large Display</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Card Corner Style</label>
                  <select
                    value={data.theme.cardRadius}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        theme: {
                          ...data.theme,
                          cardRadius: e.target.value as RadiusOption,
                        },
                      })
                    }
                    className={inputClass}
                  >
                    <option value="sharp">Sharp Swiss (4px)</option>
                    <option value="balanced">Balanced Corporate (12px)</option>
                    <option value="soft">Soft Editorial (20px)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PAGES & SECTION VISIBILITY */}
          {activeTab === 'pages' && (
            <div className="space-y-6">
              {/* Built-in Sections Toggle */}
              <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-3">
                <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                  Built-in Home Sections (Show / Hide)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      { key: 'highlights', label: 'Personal Highlights' },
                      { key: 'portfolio', label: 'Featured Portfolio' },
                      { key: 'services', label: 'Services Section' },
                      { key: 'about', label: 'About Me' },
                      { key: 'learning', label: 'Learning Beyond Design' },
                      { key: 'initiative', label: 'Banking Tayari Nepal' },
                      { key: 'insights', label: 'Insights & Articles' },
                      { key: 'skills', label: 'Skills & Tools' },
                      { key: 'files', label: 'Downloadable Files' },
                    ] as { key: keyof SectionVisibility; label: string }[]
                  ).map((sec) => (
                    <label
                      key={sec.key}
                      className="flex items-center gap-2 text-xs text-[#0B1933] dark:text-slate-200 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={data.sectionVisibility[sec.key]}
                        onChange={(e) =>
                          onUpdate({
                            ...data,
                            sectionVisibility: {
                              ...data.sectionVisibility,
                              [sec.key]: e.target.checked,
                            },
                          })
                        }
                        className="rounded border-slate-300 accent-[var(--brand-accent)]"
                      />
                      <span>{sec.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Custom Pages Builder */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                      Custom Pages
                    </h3>
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      Add dedicated pages (e.g. Loksewa Notes, Case Archive, Certificates)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCustomPage}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add New Page</span>
                  </button>
                </div>

                {data.customPages.length === 0 ? (
                  <div className="p-6 border border-dashed border-[#E8EDF4] dark:border-slate-700 rounded-xl text-center text-xs text-[#64748B] dark:text-slate-400">
                    No custom pages added yet. Click &ldquo;Add New Page&rdquo; to create one.
                  </div>
                ) : (
                  data.customPages.map((page, pageIdx) => (
                    <div
                      key={page.id}
                      className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8EDF4] dark:border-slate-800">
                        <span className="text-xs font-bold text-[#0B1933] dark:text-white">
                          Custom Page #{pageIdx + 1}: {page.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onOpenCustomPage(page.id);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                          >
                            <span>View Page</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate({
                                ...data,
                                customPages: data.customPages.filter((p) => p.id !== page.id),
                              })
                            }
                            aria-label={`Delete ${page.title}`}
                            className="p-1.5 text-[#64748B] hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className={labelClass}>Page Title</label>
                          <input
                            type="text"
                            value={page.title}
                            onChange={(e) => {
                              const next = [...data.customPages];
                              next[pageIdx] = { ...page, title: e.target.value };
                              onUpdate({ ...data, customPages: next });
                            }}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Navbar Link Label</label>
                          <input
                            type="text"
                            value={page.navLabel}
                            onChange={(e) => {
                              const next = [...data.customPages];
                              next[pageIdx] = { ...page, navLabel: e.target.value };
                              onUpdate({ ...data, customPages: next });
                            }}
                            className={inputClass}
                          />
                        </div>
                        <div className="flex items-end pb-2">
                          <label className="flex items-center gap-2 text-xs font-medium text-[#0B1933] dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={page.showInNav}
                              onChange={(e) => {
                                const next = [...data.customPages];
                                next[pageIdx] = { ...page, showInNav: e.target.checked };
                                onUpdate({ ...data, customPages: next });
                              }}
                              className="accent-[var(--brand-accent)]"
                            />
                            <span>Show in Top Navigation</span>
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>Page Subtitle</label>
                        <input
                          type="text"
                          value={page.subtitle}
                          onChange={(e) => {
                            const next = [...data.customPages];
                            next[pageIdx] = { ...page, subtitle: e.target.value };
                            onUpdate({ ...data, customPages: next });
                          }}
                          className={inputClass}
                        />
                      </div>

                      {/* Banner Image Upload / Zoom / Delete */}
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-lg cursor-pointer hover:border-[var(--brand-accent)]">
                          <ImagePlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                          <span>{page.bannerImage ? 'Change Banner Image' : 'Upload Banner Image'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImagePickAndZoom(e, {
                                title: `Zoom & Crop Banner: ${page.title}`,
                                aspectRatio: 16 / 9,
                                shape: 'rect',
                                onSave: (url) => {
                                  const next = [...data.customPages];
                                  next[pageIdx] = { ...page, bannerImage: url };
                                  onUpdate({ ...data, customPages: next });
                                },
                              })
                            }
                          />
                        </label>
                        {page.bannerImage && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setImageEditorTarget({
                                  title: `Zoom & Crop Banner: ${page.title}`,
                                  imageUrl: page.bannerImage,
                                  aspectRatio: 16 / 9,
                                  shape: 'rect',
                                  onSave: (url) => {
                                    const next = [...data.customPages];
                                    next[pageIdx] = { ...page, bannerImage: url };
                                    onUpdate({ ...data, customPages: next });
                                  },
                                  onRemove: () => {
                                    const next = [...data.customPages];
                                    next[pageIdx] = { ...page, bannerImage: '' };
                                    onUpdate({ ...data, customPages: next });
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--brand-accent)] bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-lg hover:border-[var(--brand-accent)]"
                            >
                              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Zoom &amp; Crop</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...data.customPages];
                                next[pageIdx] = { ...page, bannerImage: '' };
                                onUpdate({ ...data, customPages: next });
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Remove Banner</span>
                            </button>
                          </>
                        )}
                      </div>

                      {/* Page Content Blocks */}
                      <div className="space-y-3 pt-2 border-t border-[#E8EDF4] dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#0B1933] dark:text-white">
                            Page Sections ({page.blocks.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...data.customPages];
                              next[pageIdx] = {
                                ...page,
                                blocks: [
                                  ...page.blocks,
                                  {
                                    id: `blk-${Date.now()}`,
                                    heading: 'New Section Heading',
                                    body: 'Add content here.',
                                    imageUrl: '',
                                  },
                                ],
                              };
                              onUpdate({ ...data, customPages: next });
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add Block</span>
                          </button>
                        </div>

                        {page.blocks.map((block, bIdx) => (
                          <div
                            key={block.id}
                            className="p-3 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-lg space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={block.heading}
                                placeholder="Section heading"
                                onChange={(e) => {
                                  const next = [...data.customPages];
                                  const blocks = [...page.blocks];
                                  blocks[bIdx] = { ...block, heading: e.target.value };
                                  next[pageIdx] = { ...page, blocks };
                                  onUpdate({ ...data, customPages: next });
                                }}
                                className={inputClass}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...data.customPages];
                                  next[pageIdx] = {
                                    ...page,
                                    blocks: page.blocks.filter((b) => b.id !== block.id),
                                  };
                                  onUpdate({ ...data, customPages: next });
                                }}
                                aria-label="Delete block"
                                className="p-2 text-[#64748B] hover:text-rose-600"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={block.body}
                              placeholder="Section text..."
                              onChange={(e) => {
                                const next = [...data.customPages];
                                const blocks = [...page.blocks];
                                blocks[bIdx] = { ...block, body: e.target.value };
                                next[pageIdx] = { ...page, blocks };
                                onUpdate({ ...data, customPages: next });
                              }}
                              className={inputClass}
                            />
                            <div className="flex flex-wrap items-center gap-3">
                              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--brand-accent)] cursor-pointer hover:underline">
                                <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{block.imageUrl ? 'Change Block Image' : 'Add Block Image'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleImagePickAndZoom(e, {
                                      title: `Zoom & Crop: ${block.heading || 'Section Image'}`,
                                      aspectRatio: 16 / 9,
                                      shape: 'rect',
                                      onSave: (url) => {
                                        const next = [...data.customPages];
                                        const blocks = [...page.blocks];
                                        blocks[bIdx] = { ...block, imageUrl: url };
                                        next[pageIdx] = { ...page, blocks };
                                        onUpdate({ ...data, customPages: next });
                                      },
                                    })
                                  }
                                />
                              </label>
                              {block.imageUrl && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setImageEditorTarget({
                                        title: `Zoom & Crop: ${block.heading || 'Section Image'}`,
                                        imageUrl: block.imageUrl || null,
                                        aspectRatio: 16 / 9,
                                        shape: 'rect',
                                        onSave: (url) => {
                                          const next = [...data.customPages];
                                          const blocks = [...page.blocks];
                                          blocks[bIdx] = { ...block, imageUrl: url };
                                          next[pageIdx] = { ...page, blocks };
                                          onUpdate({ ...data, customPages: next });
                                        },
                                        onRemove: () => {
                                          const next = [...data.customPages];
                                          const blocks = [...page.blocks];
                                          blocks[bIdx] = { ...block, imageUrl: '' };
                                          next[pageIdx] = { ...page, blocks };
                                          onUpdate({ ...data, customPages: next });
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-primary)] dark:text-slate-200 hover:underline"
                                  >
                                    <ZoomIn className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                                    <span>Zoom &amp; Crop</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...data.customPages];
                                      const blocks = [...page.blocks];
                                      blocks[bIdx] = { ...block, imageUrl: '' };
                                      next[pageIdx] = { ...page, blocks };
                                      onUpdate({ ...data, customPages: next });
                                    }}
                                    className="text-xs text-rose-600 hover:underline"
                                  >
                                    Delete Image
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SERVICES */}
          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Add, edit, or delete services shown on your site
                </span>
                <button
                  type="button"
                  onClick={handleAddService}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Service</span>
                </button>
              </div>

              {data.services.map((srv, idx) => (
                <div
                  key={srv.id}
                  className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1933] dark:text-white">
                      Service #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          ...data,
                          services: data.services.filter((s) => s.id !== srv.id),
                        })
                      }
                      aria-label={`Delete ${srv.title}`}
                      className="p-1.5 text-[#64748B] hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Service Title</label>
                      <input
                        type="text"
                        value={srv.title}
                        onChange={(e) => {
                          const next = [...data.services];
                          next[idx] = { ...srv, title: e.target.value };
                          onUpdate({ ...data, services: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Category Label</label>
                      <input
                        type="text"
                        value={srv.category}
                        onChange={(e) => {
                          const next = [...data.services];
                          next[idx] = { ...srv, category: e.target.value };
                          onUpdate({ ...data, services: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Description</label>
                    <textarea
                      rows={2}
                      value={srv.description}
                      onChange={(e) => {
                        const next = [...data.services];
                        next[idx] = { ...srv, description: e.target.value };
                        onUpdate({ ...data, services: next });
                      }}
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Deliverables</label>
                      <input
                        type="text"
                        value={srv.deliverables}
                        onChange={(e) => {
                          const next = [...data.services];
                          next[idx] = { ...srv, deliverables: e.target.value };
                          onUpdate({ ...data, services: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Timeline / Pricing Note</label>
                      <input
                        type="text"
                        value={srv.timelineNote}
                        onChange={(e) => {
                          const next = [...data.services];
                          next[idx] = { ...srv, timelineNote: e.target.value };
                          onUpdate({ ...data, services: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: PROJECTS (WITH DIRECT IMAGE UPLOAD & DELETE) */}
          {activeTab === 'projects' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-xs font-medium text-[#64748B] dark:text-slate-400 block">
                    Upload, replace, or delete project images and Behance links
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                      Set All Cards Ratio:
                    </span>
                    {(['4:3', '6:7', '1:1', '16:9'] as ImageRatioOption[]).map((ratioOpt) => (
                      <button
                        key={`bulk-ratio-${ratioOpt}`}
                        type="button"
                        onClick={() =>
                          onUpdate({
                            ...data,
                            projects: data.projects.map((p) => ({
                              ...p,
                              thumbnailRatio: ratioOpt,
                            })),
                          })
                        }
                        className="px-2 py-0.5 text-[11px] font-mono font-semibold text-[var(--brand-primary)] dark:text-slate-200 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] rounded"
                      >
                        {ratioOpt === '6:7' ? '6:7 (6×7)' : ratioOpt}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const existingIds = new Set(data.projects.map((p) => p.id));
                      const missing = BEHANCE_RISHI_PROJECTS.filter(
                        (p) => !existingIds.has(p.id)
                      );
                      onUpdate({
                        ...data,
                        projects: [...missing, ...data.projects],
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-100 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                  >
                    <span>Load Behance Works ({BEHANCE_RISHI_PROJECTS.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddProject}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Project</span>
                  </button>
                </div>
              </div>

              {data.projects.map((proj, idx) => (
                <div
                  key={proj.id}
                  className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1933] dark:text-white">
                      Project #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          ...data,
                          projects: data.projects.filter((p) => p.id !== proj.id),
                        })
                      }
                      aria-label={`Delete ${proj.title}`}
                      className="p-1.5 text-[#64748B] hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Thumbnail Upload / Zoom / Delete Row */}
                  <div className="flex flex-wrap items-center gap-4 p-3 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-lg">
                    <div
                      className={`rounded-md overflow-hidden bg-slate-100 dark:bg-slate-900 border border-[#E8EDF4] dark:border-slate-700 shrink-0 flex items-center justify-center ${
                        proj.thumbnailRatio === '6:7'
                          ? 'w-16 aspect-[6/7]'
                          : proj.thumbnailRatio === '1:1'
                            ? 'w-16 h-16'
                            : proj.thumbnailRatio === '16:9'
                              ? 'w-24 aspect-video'
                              : 'w-20 h-14'
                      }`}
                    >
                      {proj.imageUrl ? (
                        <img
                          src={proj.imageUrl}
                          alt={proj.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] text-[#64748B]">No Image</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 rounded-lg cursor-pointer hover:border-[var(--brand-accent)]">
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                        <span>{proj.imageUrl ? 'Change Image' : 'Upload Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleImagePickAndZoom(e, {
                              title: `Zoom & Crop: ${proj.title}`,
                              aspectRatio:
                                IMAGE_RATIO_VALUES[proj.thumbnailRatio || '4:3'],
                              shape: 'rect',
                              onSave: (url) => {
                                const next = [...data.projects];
                                next[idx] = { ...proj, imageUrl: url };
                                onUpdate({ ...data, projects: next });
                              },
                            })
                          }
                        />
                      </label>
                      {proj.imageUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setImageEditorTarget({
                                title: `Zoom & Crop: ${proj.title}`,
                                imageUrl: proj.imageUrl,
                                aspectRatio:
                                  IMAGE_RATIO_VALUES[proj.thumbnailRatio || '4:3'],
                                shape: 'rect',
                                onSave: (url) => {
                                  const next = [...data.projects];
                                  next[idx] = { ...proj, imageUrl: url };
                                  onUpdate({ ...data, projects: next });
                                },
                                onRemove: () => {
                                  const next = [...data.projects];
                                  next[idx] = { ...proj, imageUrl: '' };
                                  onUpdate({ ...data, projects: next });
                                },
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--brand-accent)] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                          >
                            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Zoom &amp; Crop</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...data.projects];
                              next[idx] = { ...proj, imageUrl: '' };
                              onUpdate({ ...data, projects: next });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete Image</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Card Thumbnail Display Mode & Image Frame Ratio */}
                  <div className="p-3 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#0B1933] dark:text-white flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                          <span>Thumbnail Display Style</span>
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          Choose single cover photo or multi-image collage on Featured Works cards.
                        </p>
                      </div>
                      <div className="inline-flex rounded-lg border border-[#E8EDF4] dark:border-slate-700 bg-[#F5F7FB] dark:bg-[#060E1F] p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...data.projects];
                            next[idx] = { ...proj, thumbnailMode: 'single' };
                            onUpdate({ ...data, projects: next });
                          }}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                            (proj.thumbnailMode || 'single') === 'single'
                              ? 'bg-white dark:bg-[#0B1933] text-[var(--brand-primary)] dark:text-white shadow-xs'
                              : 'text-[#64748B] dark:text-slate-400 hover:text-[#0B1933] dark:hover:text-white'
                          }`}
                        >
                          Single Cover
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...data.projects];
                            next[idx] = { ...proj, thumbnailMode: 'collage' };
                            onUpdate({ ...data, projects: next });
                          }}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                            proj.thumbnailMode === 'collage'
                              ? 'bg-white dark:bg-[#0B1933] text-[var(--brand-primary)] dark:text-white shadow-xs'
                              : 'text-[#64748B] dark:text-slate-400 hover:text-[#0B1933] dark:hover:text-white'
                          }`}
                        >
                          Multiple Collage
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#E8EDF4] dark:border-slate-800">
                      <div>
                        <p className="text-xs font-semibold text-[#0B1933] dark:text-white">
                          Image Frame Ratio
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          Set card box proportion (4:3 standard, 6:7 portrait 6×7 inch, 1:1 square, 16:9 wide).
                        </p>
                      </div>
                      <div className="inline-flex flex-wrap rounded-lg border border-[#E8EDF4] dark:border-slate-700 bg-[#F5F7FB] dark:bg-[#060E1F] p-0.5">
                        {(['4:3', '6:7', '1:1', '16:9'] as ImageRatioOption[]).map(
                          (ratioOpt) => (
                            <button
                              key={`${proj.id}-ratio-${ratioOpt}`}
                              type="button"
                              onClick={() => {
                                const next = [...data.projects];
                                next[idx] = { ...proj, thumbnailRatio: ratioOpt };
                                onUpdate({ ...data, projects: next });
                              }}
                              className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md transition-colors ${
                                (proj.thumbnailRatio || '4:3') === ratioOpt
                                  ? 'bg-white dark:bg-[#0B1933] text-[var(--brand-primary)] dark:text-white shadow-xs'
                                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#0B1933] dark:hover:text-white'
                              }`}
                            >
                              {ratioOpt === '6:7' ? '6:7 (6×7)' : ratioOpt}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Multi-Image Project Gallery Upload & Management */}
                  <div className="p-3 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#0B1933] dark:text-white">
                          Additional Gallery Images ({(proj.galleryImages || []).length}/12)
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          Shown in full view when visitors open this work (and in Collage thumbnail mode).
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingProjectGalleryId === proj.id
                            ? 'Uploading...'
                            : 'Upload Multiple Images'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => handleAddMultipleProjectImages(e, idx)}
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="url"
                        value={galleryUrlDrafts[proj.id] || ''}
                        onChange={(e) =>
                          setGalleryUrlDrafts((prev) => ({
                            ...prev,
                            [proj.id]: e.target.value,
                          }))
                        }
                        placeholder="Paste additional image URL (https://...)"
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const rawUrl = (galleryUrlDrafts[proj.id] || '').trim();
                          if (!rawUrl) return;
                          const next = [...data.projects];
                          const currentGallery = Array.isArray(proj.galleryImages)
                            ? proj.galleryImages
                            : [];
                          if (!proj.imageUrl) {
                            next[idx] = { ...proj, imageUrl: rawUrl };
                          } else {
                            next[idx] = {
                              ...proj,
                              galleryImages: [...currentGallery, rawUrl].slice(0, 12),
                            };
                          }
                          onUpdate({ ...data, projects: next });
                          setGalleryUrlDrafts((prev) => ({ ...prev, [proj.id]: '' }));
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add URL</span>
                      </button>
                    </div>

                    {(proj.galleryImages || []).length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 pt-1">
                        {(proj.galleryImages || []).map((gUrl, gIdx) => (
                          <div
                            key={`${proj.id}-gal-${gIdx}`}
                            className="group relative rounded-lg border border-[#E8EDF4] dark:border-slate-700 bg-[#F5F7FB] dark:bg-[#060E1F] overflow-hidden"
                          >
                            <div
                              className={`w-full overflow-hidden bg-slate-100 dark:bg-slate-900 ${
                                proj.thumbnailRatio === '6:7'
                                  ? 'aspect-[6/7]'
                                  : proj.thumbnailRatio === '1:1'
                                    ? 'aspect-square'
                                    : proj.thumbnailRatio === '16:9'
                                      ? 'aspect-video'
                                      : 'aspect-[4/3]'
                              }`}
                            >
                              <img
                                src={gUrl}
                                alt={`${proj.title} gallery ${gIdx + 2}`}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="p-1.5 flex items-center justify-between gap-1 border-t border-[#E8EDF4] dark:border-slate-800 bg-white dark:bg-[#0B1933]">
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={gIdx === 0}
                                  onClick={() => {
                                    const arr = [...(proj.galleryImages || [])];
                                    const [moved] = arr.splice(gIdx, 1);
                                    arr.splice(gIdx - 1, 0, moved);
                                    const next = [...data.projects];
                                    next[idx] = { ...proj, galleryImages: arr };
                                    onUpdate({ ...data, projects: next });
                                  }}
                                  aria-label="Move image left"
                                  className="p-1 text-[#64748B] hover:text-[#0B1933] dark:hover:text-white disabled:opacity-30"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={gIdx === (proj.galleryImages || []).length - 1}
                                  onClick={() => {
                                    const arr = [...(proj.galleryImages || [])];
                                    const [moved] = arr.splice(gIdx, 1);
                                    arr.splice(gIdx + 1, 0, moved);
                                    const next = [...data.projects];
                                    next[idx] = { ...proj, galleryImages: arr };
                                    onUpdate({ ...data, projects: next });
                                  }}
                                  aria-label="Move image right"
                                  className="p-1 text-[#64748B] hover:text-[#0B1933] dark:hover:text-white disabled:opacity-30"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const arr = [...(proj.galleryImages || [])];
                                    const picked = arr[gIdx];
                                    if (proj.imageUrl) {
                                      arr[gIdx] = proj.imageUrl;
                                    } else {
                                      arr.splice(gIdx, 1);
                                    }
                                    const next = [...data.projects];
                                    next[idx] = { ...proj, imageUrl: picked, galleryImages: arr };
                                    onUpdate({ ...data, projects: next });
                                  }}
                                  title="Make cover image"
                                  className="px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded"
                                >
                                  Cover
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setImageEditorTarget({
                                      title: `Zoom & Crop: ${proj.title} (#${gIdx + 2})`,
                                      imageUrl: gUrl,
                                      aspectRatio:
                                        IMAGE_RATIO_VALUES[proj.thumbnailRatio || '4:3'],
                                      shape: 'rect',
                                      onSave: (croppedUrl) => {
                                        const arr = [...(proj.galleryImages || [])];
                                        arr[gIdx] = croppedUrl;
                                        const next = [...data.projects];
                                        next[idx] = { ...proj, galleryImages: arr };
                                        onUpdate({ ...data, projects: next });
                                      },
                                    })
                                  }
                                  aria-label="Zoom and crop gallery image"
                                  className="p-1 text-[var(--brand-accent)] hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                                >
                                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const arr = (proj.galleryImages || []).filter(
                                      (_, i) => i !== gIdx
                                    );
                                    const next = [...data.projects];
                                    next[idx] = { ...proj, galleryImages: arr };
                                    onUpdate({ ...data, projects: next });
                                  }}
                                  aria-label="Remove gallery image"
                                  className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Title</label>
                      <input
                        type="text"
                        value={proj.title}
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = { ...proj, title: e.target.value };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Category</label>
                      <select
                        value={proj.category}
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = {
                            ...proj,
                            category: e.target.value as ProjectCategory,
                          };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      >
                        {PROJECT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Client / Context</label>
                      <input
                        type="text"
                        value={proj.clientLabel}
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = { ...proj, clientLabel: e.target.value };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Year / Tag</label>
                      <input
                        type="text"
                        value={proj.yearLabel}
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = { ...proj, yearLabel: e.target.value };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Deliverables</label>
                      <input
                        type="text"
                        value={proj.deliverables}
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = { ...proj, deliverables: e.target.value };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Image URL (optional — or upload above)</label>
                      <input
                        type="url"
                        value={proj.imageUrl.startsWith('data:') ? '' : proj.imageUrl}
                        placeholder={
                          proj.imageUrl.startsWith('data:')
                            ? 'Uploaded custom image active'
                            : 'https://... or /src/assets/...'
                        }
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = { ...proj, imageUrl: e.target.value };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Behance / Live Project Link (optional)</label>
                      <input
                        type="url"
                        value={proj.externalUrl || ''}
                        placeholder="https://www.behance.net/gallery/..."
                        onChange={(e) => {
                          const next = [...data.projects];
                          next[idx] = { ...proj, externalUrl: e.target.value };
                          onUpdate({ ...data, projects: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Short Description</label>
                    <textarea
                      rows={2}
                      value={proj.shortDescription}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...proj, shortDescription: e.target.value };
                        onUpdate({ ...data, projects: next });
                      }}
                      className={inputClass}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 5: ARTICLES (WITH IMAGE UPLOAD & DELETE) */}
          {activeTab === 'articles' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Manage Insights &amp; Perspectives articles and featured images
                </span>
                <button
                  type="button"
                  onClick={handleAddArticle}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Article</span>
                </button>
              </div>

              {data.articles.map((art, idx) => (
                <div
                  key={art.id}
                  className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0B1933] dark:text-white">
                      Article #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          ...data,
                          articles: data.articles.filter((a) => a.id !== art.id),
                        })
                      }
                      aria-label={`Delete ${art.title}`}
                      className="p-1.5 text-[#64748B] hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Article Image Upload / Zoom / Delete */}
                  <div className="flex flex-wrap items-center gap-4 p-3 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 rounded-lg">
                    <div className="w-20 h-14 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-900 border border-[#E8EDF4] dark:border-slate-700 shrink-0 flex items-center justify-center">
                      {art.imageUrl ? (
                        <img
                          src={art.imageUrl}
                          alt={art.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] text-[#64748B]">No Image</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 rounded-lg cursor-pointer hover:border-[var(--brand-accent)]">
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                        <span>{art.imageUrl ? 'Change Image' : 'Upload Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleImagePickAndZoom(e, {
                              title: `Zoom & Crop: ${art.title}`,
                              aspectRatio: 16 / 9,
                              shape: 'rect',
                              onSave: (url) => {
                                const next = [...data.articles];
                                next[idx] = { ...art, imageUrl: url };
                                onUpdate({ ...data, articles: next });
                              },
                            })
                          }
                        />
                      </label>
                      {art.imageUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setImageEditorTarget({
                                title: `Zoom & Crop: ${art.title}`,
                                imageUrl: art.imageUrl,
                                aspectRatio: 16 / 9,
                                shape: 'rect',
                                onSave: (url) => {
                                  const next = [...data.articles];
                                  next[idx] = { ...art, imageUrl: url };
                                  onUpdate({ ...data, articles: next });
                                },
                                onRemove: () => {
                                  const next = [...data.articles];
                                  next[idx] = { ...art, imageUrl: '' };
                                  onUpdate({ ...data, articles: next });
                                },
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--brand-accent)] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                          >
                            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Zoom &amp; Crop</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...data.articles];
                              next[idx] = { ...art, imageUrl: '' };
                              onUpdate({ ...data, articles: next });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete Image</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Article Title</label>
                      <input
                        type="text"
                        value={art.title}
                        onChange={(e) => {
                          const next = [...data.articles];
                          next[idx] = { ...art, title: e.target.value };
                          onUpdate({ ...data, articles: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Category</label>
                      <select
                        value={art.category}
                        onChange={(e) => {
                          const next = [...data.articles];
                          next[idx] = {
                            ...art,
                            category: e.target.value as ArticleCategory,
                          };
                          onUpdate({ ...data, articles: next });
                        }}
                        className={inputClass}
                      >
                        {ARTICLE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Published Date</label>
                      <input
                        type="text"
                        value={art.publishedDate}
                        onChange={(e) => {
                          const next = [...data.articles];
                          next[idx] = { ...art, publishedDate: e.target.value };
                          onUpdate({ ...data, articles: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Read Time</label>
                      <input
                        type="text"
                        value={art.readTime}
                        onChange={(e) => {
                          const next = [...data.articles];
                          next[idx] = { ...art, readTime: e.target.value };
                          onUpdate({ ...data, articles: next });
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Excerpt</label>
                    <textarea
                      rows={2}
                      value={art.excerpt}
                      onChange={(e) => {
                        const next = [...data.articles];
                        next[idx] = { ...art, excerpt: e.target.value };
                        onUpdate({ ...data, articles: next });
                      }}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Full Article Body (Separate paragraphs with a blank line)
                    </label>
                    <textarea
                      rows={3}
                      value={art.content.join('\n\n')}
                      onChange={(e) => {
                        const next = [...data.articles];
                        next[idx] = {
                          ...art,
                          content: e.target.value
                            .split(/\n\s*\n/)
                            .map((p) => p.trim())
                            .filter(Boolean),
                        };
                        onUpdate({ ...data, articles: next });
                      }}
                      className={inputClass}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 6: IDENTITY, ABOUT, INITIATIVE & SKILLS */}
          {activeTab === 'identity' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Display Name</label>
                  <input
                    type="text"
                    value={data.name}
                    onChange={(e) => onUpdate({ ...data, name: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Hero Kicker</label>
                  <input
                    type="text"
                    value={data.heroBadge}
                    onChange={(e) => onUpdate({ ...data, heroBadge: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Hero Introduction</label>
                <textarea
                  rows={2}
                  value={data.heroIntro}
                  onChange={(e) => onUpdate({ ...data, heroIntro: e.target.value })}
                  className={inputClass}
                />
              </div>

              {/* Portrait Image Management */}
              <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {data.portraitDataUrl && (
                    <img
                      src={data.portraitDataUrl}
                      alt={data.name}
                      className="w-12 h-12 rounded-full object-cover border border-[#E8EDF4] dark:border-slate-700 shrink-0"
                    />
                  )}
                  <div>
                    <div className="text-xs font-bold text-[#0B1933] dark:text-white">
                      Hero Profile Portrait Photo
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-slate-400">
                      {data.portraitDataUrl ? 'Custom portrait uploaded' : 'Using placeholder portrait slot'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-lg cursor-pointer hover:border-[var(--brand-accent)]">
                    <ImagePlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>{data.portraitDataUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImagePickAndZoom(e, {
                          title: 'Hero Portrait — Zoom & Crop',
                          aspectRatio: 1,
                          shape: 'circle',
                          onSave: (url) => onUpdate({ ...data, portraitDataUrl: url }),
                        })
                      }
                    />
                  </label>
                  {data.portraitDataUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setImageEditorTarget({
                            title: 'Hero Portrait — Zoom & Crop',
                            imageUrl: data.portraitDataUrl,
                            aspectRatio: 1,
                            shape: 'circle',
                            onSave: (url) => onUpdate({ ...data, portraitDataUrl: url }),
                            onRemove: () => onUpdate({ ...data, portraitDataUrl: null }),
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--brand-accent)] bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                      >
                        <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Zoom &amp; Crop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdate({ ...data, portraitDataUrl: null })}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete Photo</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* About & Education */}
              <div className="space-y-3 pt-4 border-t border-[#E8EDF4] dark:border-slate-800">
                <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                  About Me &amp; Education
                </h3>
                <div>
                  <label className={labelClass}>About Introduction</label>
                  <textarea
                    rows={2}
                    value={data.about.introduction}
                    onChange={(e) =>
                      onUpdate({
                        ...data,
                        about: { ...data.about, introduction: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Education</label>
                    <textarea
                      rows={2}
                      value={data.about.educationPlaceholder}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          about: { ...data.about, educationPlaceholder: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Career &amp; Learning Goals</label>
                    <textarea
                      rows={2}
                      value={data.about.careerGoalsPlaceholder}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          about: { ...data.about, careerGoalsPlaceholder: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Banking Tayari Nepal Initiative + Image */}
              <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-3">
                <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                  Initiative: {data.initiative.name}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Initiative Title</label>
                    <input
                      type="text"
                      value={data.initiative.name}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          initiative: { ...data.initiative, name: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Platform URL</label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={data.initiative.platformUrl}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          initiative: { ...data.initiative, platformUrl: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-20 h-14 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-900 border border-[#E8EDF4] dark:border-slate-700 shrink-0 flex items-center justify-center">
                    {data.initiative.imageUrl ? (
                      <img
                        src={data.initiative.imageUrl}
                        alt={data.initiative.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-[#64748B]">No Image</span>
                    )}
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-lg cursor-pointer hover:border-[var(--brand-accent)]">
                    <ImagePlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>{data.initiative.imageUrl ? 'Change Initiative Image' : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImagePickAndZoom(e, {
                          title: `Zoom & Crop: ${data.initiative.name}`,
                          aspectRatio: 16 / 9,
                          shape: 'rect',
                          onSave: (url) =>
                            onUpdate({
                              ...data,
                              initiative: { ...data.initiative, imageUrl: url },
                            }),
                        })
                      }
                    />
                  </label>
                  {data.initiative.imageUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setImageEditorTarget({
                            title: `Zoom & Crop: ${data.initiative.name}`,
                            imageUrl: data.initiative.imageUrl,
                            aspectRatio: 16 / 9,
                            shape: 'rect',
                            onSave: (url) =>
                              onUpdate({
                                ...data,
                                initiative: { ...data.initiative, imageUrl: url },
                              }),
                            onRemove: () =>
                              onUpdate({
                                ...data,
                                initiative: { ...data.initiative, imageUrl: '' },
                              }),
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--brand-accent)] bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-lg"
                      >
                        <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Zoom &amp; Crop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate({
                            ...data,
                            initiative: { ...data.initiative, imageUrl: '' },
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete Image</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Social Links */}
              <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800">
                <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white mb-3">
                  Social &amp; Email Links
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className={labelClass}>Email</label>
                    <input
                      type="email"
                      placeholder="you@domain.com"
                      value={data.socials.email}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          socials: { ...data.socials, email: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Behance</label>
                    <input
                      type="url"
                      placeholder="https://behance.net/..."
                      value={data.socials.behance}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          socials: { ...data.socials, behance: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>LinkedIn</label>
                    <input
                      type="url"
                      placeholder="https://linkedin.com/in/..."
                      value={data.socials.linkedin}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          socials: { ...data.socials, linkedin: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>YouTube</label>
                    <input
                      type="url"
                      placeholder="https://youtube.com/@..."
                      value={data.socials.youtube}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          socials: { ...data.socials, youtube: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>GitHub</label>
                    <input
                      type="url"
                      placeholder="https://github.com/..."
                      value={data.socials.github}
                      onChange={(e) =>
                        onUpdate({
                          ...data,
                          socials: { ...data.socials, github: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Skills Add / Edit / Remove */}
              <div className="pt-3 border-t border-[#E8EDF4] dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                    Skills &amp; Software Tools ({data.skills.length})
                  </h3>
                  <button
                    type="button"
                    onClick={handleAddSkill}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Tool</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.skills.map((skill, idx) => (
                    <div
                      key={skill.id}
                      className="p-3 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-lg flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={skill.code}
                        onChange={(e) => {
                          const next = [...data.skills];
                          next[idx] = { ...skill, code: e.target.value };
                          onUpdate({ ...data, skills: next });
                        }}
                        className="w-12 px-2 py-1.5 text-xs font-mono text-center text-[#0B1933] dark:text-white bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-md"
                      />
                      <input
                        type="text"
                        value={skill.name}
                        onChange={(e) => {
                          const next = [...data.skills];
                          next[idx] = { ...skill, name: e.target.value };
                          onUpdate({ ...data, skills: next });
                        }}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate({
                            ...data,
                            skills: data.skills.filter((s) => s.id !== skill.id),
                          })
                        }
                        aria-label={`Remove ${skill.name}`}
                        className="p-1.5 text-[#64748B] hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: FILES & BACKUP */}
          {activeTab === 'files' && (
            <div className="space-y-6">
              {/* CV Upload / Delete */}
              <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-bold text-[#0B1933] dark:text-white">
                      Official Curriculum Vitae (CV)
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-slate-400">
                      {data.cvFileName ? `Attached: ${data.cvFileName}` : 'No CV uploaded yet'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={cvInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={handleCvUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => cvInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-700 rounded-lg"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>{data.cvDataUrl ? 'Replace CV' : 'Upload CV'}</span>
                  </button>
                  {data.cvDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({ ...data, cvFileName: null, cvDataUrl: null })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete CV</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Public Downloadable Resource Files */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                      Public Resource Files ({data.uploadedFiles.length})
                    </h3>
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      Upload PDFs, brochures, certificates, or study notes
                    </p>
                  </div>
                  <div>
                    <input
                      ref={resourceInputRef}
                      type="file"
                      onChange={handleResourceUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => resourceInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload File</span>
                    </button>
                  </div>
                </div>

                {data.uploadedFiles.length > 0 && (
                  <div className="space-y-2">
                    {data.uploadedFiles.map((f) => (
                      <div
                        key={f.id}
                        className="p-3 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-lg flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0B1933] dark:text-white truncate">
                            {f.name}
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {f.category} · {f.sizeLabel} · {f.uploadedAt}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={f.dataUrl}
                            download={f.name}
                            className="p-1.5 text-[var(--brand-accent)]"
                            aria-label={`Download ${f.name}`}
                          >
                            <Download className="w-4 h-4" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate({
                                ...data,
                                uploadedFiles: data.uploadedFiles.filter((x) => x.id !== f.id),
                              })
                            }
                            aria-label={`Delete ${f.name}`}
                            className="p-1.5 text-[#64748B] hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Full Site JSON Export / Import */}
              <div className="p-4 bg-[#F5F7FB] dark:bg-[#060E1F] border border-[#E8EDF4] dark:border-slate-800 rounded-xl space-y-3">
                <h3 className="text-xs font-semibold text-[#0B1933] dark:text-white">
                  Backup &amp; Restore Configuration
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Export your entire customized theme, pages, services, projects, and files as JSON
                  or import a previous backup.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export Backup JSON</span>
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0B1933] text-[#0B1933] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 rounded-lg"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                    <span>Import Backup JSON</span>
                  </button>
                </div>
                {importError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {importError}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[#E8EDF4] dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              onResetAll();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#64748B] hover:text-rose-600 dark:text-slate-400"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Restore Default Site</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 min-h-[40px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-90 rounded-lg transition-opacity"
          >
            Done Customizing
          </button>
        </div>
      </div>

      <ImageEditorModal
        isOpen={Boolean(imageEditorTarget)}
        initialImageUrl={imageEditorTarget?.imageUrl || null}
        title={imageEditorTarget?.title}
        aspectRatio={imageEditorTarget?.aspectRatio}
        shape={imageEditorTarget?.shape}
        onSave={(croppedUrl) => {
          imageEditorTarget?.onSave(croppedUrl);
          setImageEditorTarget(null);
        }}
        onRemove={
          imageEditorTarget?.onRemove
            ? () => {
                imageEditorTarget.onRemove?.();
                setImageEditorTarget(null);
              }
            : undefined
        }
        onClose={() => setImageEditorTarget(null)}
      />
    </div>
  );
}
