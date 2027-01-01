import { FormEvent, useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Check,
  Database,
  FileText,
  HardDriveDownload,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  Mail,
  Pencil,
  Plus,
  Settings,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BLOG_CATEGORIES,
  CmsArticle,
  ContactInquiry,
  KNOWLEDGE_TOPICS,
  LOKSEWA_SUBJECTS,
  LoksewaNote,
  LoksewaNoteType,
  MCQ_TOPICS,
  McqDifficulty,
  McqQuestion,
  NRB_CATEGORIES,
  NrbClassification,
  NrbNote,
  RESOURCE_CATEGORIES,
  ResourceCategory,
  StudyResource,
  estimateReadTime,
  slugifyText,
} from '../data/knowledgeDefaults';
import {
  IMAGE_RATIO_VALUES,
  ImageRatioOption,
  PROJECT_CATEGORIES,
  PortfolioProject,
  PortfolioSiteData,
  ProjectCategory,
} from '../data/siteData';
import {
  COLLECTIONS,
  deleteCollectionDoc,
  deleteMcqRecord,
  markContactMessageRead,
  syncStarterCollectionsToFirestore,
  upsertArticleRecord,
  upsertLoksewaRecord,
  upsertMcqRecord,
  upsertNrbRecord,
  upsertProjectRecord,
  upsertResourceRecord,
} from '../services/cmsSync';
import { postServerAuditEvent } from '../services/apiClient';
import {
  fileToLightweightDataUrl,
  formatBytes,
  readFileAsDataUrl,
  validateDocumentFile,
} from '../utils/fileHelpers';
import { usePageSeo } from '../utils/seo';
import { appendAdminAuditEntry } from '../utils/securityGuards';
import { getSafeExternalUrl, getSafeMailtoUrl } from '../utils/url';
import type { EditorTab } from '../components/ContentStudioModal';
import { AdminAnalyticsPanel } from '../components/AdminAnalyticsPanel';
import { AdminSecurityBackupPanel } from '../components/AdminSecurityBackupPanel';
import { AdminQuizRecordsPanel } from '../components/AdminQuizRecordsPanel';

export type AdminTabKey =
  | 'overview'
  | 'analytics'
  | 'backup'
  | 'articles'
  | 'loksewa'
  | 'nrb'
  | 'portfolio'
  | 'resources'
  | 'mcqs'
  | 'student-mcq'
  | 'messages'
  | 'settings';

interface AdminDashboardPageProps {
  isOwner: boolean;
  authReady: boolean;
  ownerUid: string | null;
  siteData: PortfolioSiteData;
  articles: CmsArticle[];
  projects: PortfolioProject[];
  loksewaNotes: LoksewaNote[];
  nrbNotes: NrbNote[];
  resources: StudyResource[];
  mcqs: McqQuestion[];
  messages: ContactInquiry[];
  mediaCache: Map<string, string>;
  onUpdateSiteData: (next: PortfolioSiteData) => void;
  onOpenLegacyStudio: (tab: EditorTab) => void;
  onOpenImageCropper: (opts: {
    title: string;
    imageUrl: string | null;
    aspectRatio: number;
    onSave: (url: string) => void;
  }) => void;
}

const TABS: {
  key: AdminTabKey;
  label: string;
  group: 'Workspace' | 'Content' | 'System';
  icon: typeof LayoutDashboard;
}[] = [
  { key: 'overview', label: 'Overview', group: 'Workspace', icon: LayoutDashboard },
  { key: 'articles', label: 'Articles & Hub', group: 'Content', icon: BookOpen },
  { key: 'loksewa', label: 'Loksewa Notes', group: 'Content', icon: FileText },
  { key: 'nrb', label: 'NRB & Banking', group: 'Content', icon: Landmark },
  { key: 'portfolio', label: 'Portfolio', group: 'Content', icon: Briefcase },
  { key: 'resources', label: 'Resources', group: 'Content', icon: Upload },
  { key: 'mcqs', label: 'MCQ Bank', group: 'Content', icon: HelpCircle },
  { key: 'student-mcq', label: 'Student & Results', group: 'Workspace', icon: Database },
  { key: 'messages', label: 'Messages', group: 'Workspace', icon: Mail },
  { key: 'analytics', label: 'Visitor Analytics', group: 'System', icon: BarChart3 },
  { key: 'backup', label: 'Backup & Restore', group: 'System', icon: HardDriveDownload },
  { key: 'settings', label: 'Site Settings', group: 'System', icon: Settings },
];

function resolveAdminTab(rawTab: string | null): AdminTabKey {
  if (rawTab === 'security') return 'backup';
  return TABS.some((t) => t.key === rawTab) ? (rawTab as AdminTabKey) : 'overview';
}

export function AdminDashboardPage({
  isOwner,
  authReady,
  ownerUid,
  siteData,
  articles,
  projects,
  loksewaNotes,
  nrbNotes,
  resources,
  mcqs,
  messages,
  mediaCache,
  onUpdateSiteData,
  onOpenLegacyStudio,
  onOpenImageCropper,
}: AdminDashboardPageProps) {
  usePageSeo({
    title: 'Admin Dashboard — Rishi Ram Thapa',
    description: 'Private owner CMS workspace.',
    path: '/admin/dashboard',
    noIndex: true,
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = resolveAdminTab(searchParams.get('tab'));
  const [activeTab, setActiveTab] = useState<AdminTabKey>(initialTab);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Sync URL query when tab switches
  const switchTab = (tab: AdminTabKey) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  useEffect(() => {
    const resolved = resolveAdminTab(searchParams.get('tab'));
    setActiveTab(resolved);
  }, [searchParams]);

  // --- Article Form State ---
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [artSection, setArtSection] = useState<'blog' | 'knowledge'>('blog');
  const [artTitle, setArtTitle] = useState('');
  const [artSubtitle, setArtSubtitle] = useState('');
  const [artCategory, setArtCategory] = useState<string>('Graphic Design');
  const [artTags, setArtTags] = useState('');
  const [artExcerpt, setArtExcerpt] = useState('');
  const [artBody, setArtBody] = useState('');
  const [artImage, setArtImage] = useState('');
  const [artStatus, setArtStatus] = useState<'draft' | 'published' | 'scheduled'>('published');
  const [artPublishAt, setArtPublishAt] = useState('');
  const [artFeatured, setArtFeatured] = useState(false);
  const [artRefLabel, setArtRefLabel] = useState('');
  const [artRefUrl, setArtRefUrl] = useState('');
  const [artSeoTitle, setArtSeoTitle] = useState('');
  const [artSeoDesc, setArtSeoDesc] = useState('');

  // --- Loksewa Form State ---
  const [editingLokId, setEditingLokId] = useState<string | null>(null);
  const [lokSubject, setLokSubject] = useState<string>(LOKSEWA_SUBJECTS[0]);
  const [lokTopic, setLokTopic] = useState('');
  const [lokType, setLokType] = useState<LoksewaNoteType>('note');
  const [lokTitle, setLokTitle] = useState('');
  const [lokPrompt, setLokPrompt] = useState('');
  const [lokSummary, setLokSummary] = useState('');
  const [lokContent, setLokContent] = useState('');
  const [lokTakeaways, setLokTakeaways] = useState('');
  const [lokStatus, setLokStatus] = useState<'draft' | 'published'>('published');

  // --- NRB Form State ---
  const [editingNrbId, setEditingNrbId] = useState<string | null>(null);
  const [nrbCategory, setNrbCategory] = useState<string>(NRB_CATEGORIES[0]);
  const [nrbTitle, setNrbTitle] = useState('');
  const [nrbSummary, setNrbSummary] = useState('');
  const [nrbContent, setNrbContent] = useState('');
  const [nrbClass, setNrbClass] = useState<NrbClassification>('educational_note');
  const [nrbSourceLabel, setNrbSourceLabel] = useState('Nepal Rastra Bank Official Portal');
  const [nrbSourceUrl, setNrbSourceUrl] = useState('https://www.nrb.org.np/');
  const [nrbStatus, setNrbStatus] = useState<'draft' | 'published'>('published');

  // --- Portfolio Form State ---
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projCategory, setProjCategory] = useState<ProjectCategory>('Graphic Design');
  const [projShortDesc, setProjShortDesc] = useState('');
  const [projBrief, setProjBrief] = useState('');
  const [projTools, setProjTools] = useState('Adobe Illustrator, Adobe Photoshop');
  const [projYear, setProjYear] = useState('2026');
  const [projRatio, setProjRatio] = useState<ImageRatioOption>('4:3');
  const [projImage, setProjImage] = useState('');
  const [projGallery, setProjGallery] = useState<string[]>([]);
  const [projFeatured, setProjFeatured] = useState(true);
  const [projExternal, setProjExternal] = useState('');

  // --- Resource Form State ---
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resCat, setResCat] = useState<ResourceCategory>('PDF Documents');
  const [resSubject, setResSubject] = useState('Loksewa & Banking');
  const [resFileName, setResFileName] = useState('');
  const [resSizeLabel, setResSizeLabel] = useState('');
  const [resMediaRef, setResMediaRef] = useState('');

  // --- MCQ Form State ---
  const [editingMcqId, setEditingMcqId] = useState<string | null>(null);
  const [mcqTopic, setMcqTopic] = useState<string>(MCQ_TOPICS[0]);
  const [mcqDiff, setMcqDiff] = useState<McqDifficulty>('basic');
  const [mcqQuestion, setMcqQuestion] = useState('');
  const [mcqOpt0, setMcqOpt0] = useState('');
  const [mcqOpt1, setMcqOpt1] = useState('');
  const [mcqOpt2, setMcqOpt2] = useState('');
  const [mcqOpt3, setMcqOpt3] = useState('');
  const [mcqCorrect, setMcqCorrect] = useState<number>(0);
  const [mcqExplanation, setMcqExplanation] = useState('');
  const [mcqRef, setMcqRef] = useState('');

  // --- Settings Draft State ---
  const [settingsForm, setSettingsForm] = useState({
    name: siteData.name,
    tagline: siteData.tagline,
    heroBadge: siteData.heroBadge,
    heroIntro: siteData.heroIntro,
    brandStatement: siteData.brandStatement,
    email: siteData.socials.email,
    location: siteData.socials.location || 'Kathmandu, Nepal',
    behance: siteData.socials.behance,
    linkedin: siteData.socials.linkedin,
    youtube: siteData.socials.youtube,
    github: siteData.socials.github,
    education: siteData.about.educationPlaceholder,
    journey: siteData.about.personalJourney || '',
    experience: siteData.about.experienceSummary || '',
    designExpertise: siteData.about.designExpertise || siteData.about.skillsSummary,
    financeFocus: siteData.about.financeFocus || siteData.about.interestsSummary,
    loksewaJourney: siteData.about.loksewaJourney || '',
    visionGoals: siteData.about.visionGoals || siteData.about.careerGoalsPlaceholder,
    initiativeName: siteData.initiative.name,
    initiativeDesc: siteData.initiative.description,
    initiativeUrl: siteData.initiative.platformUrl,
    showAbout: siteData.sectionVisibility.about,
    showPortfolio: siteData.sectionVisibility.portfolio,
    showLearning: siteData.sectionVisibility.learning,
    showInitiative: siteData.sectionVisibility.initiative,
    showInsights: siteData.sectionVisibility.insights,
    showSkills: siteData.sectionVisibility.skills,
  });

  useEffect(() => {
    setSettingsForm({
      name: siteData.name,
      tagline: siteData.tagline,
      heroBadge: siteData.heroBadge,
      heroIntro: siteData.heroIntro,
      brandStatement: siteData.brandStatement,
      email: siteData.socials.email,
      location: siteData.socials.location || 'Kathmandu, Nepal',
      behance: siteData.socials.behance,
      linkedin: siteData.socials.linkedin,
      youtube: siteData.socials.youtube,
      github: siteData.socials.github,
      education: siteData.about.educationPlaceholder,
      journey: siteData.about.personalJourney || '',
      experience: siteData.about.experienceSummary || '',
      designExpertise: siteData.about.designExpertise || siteData.about.skillsSummary,
      financeFocus: siteData.about.financeFocus || siteData.about.interestsSummary,
      loksewaJourney: siteData.about.loksewaJourney || '',
      visionGoals: siteData.about.visionGoals || siteData.about.careerGoalsPlaceholder,
      initiativeName: siteData.initiative.name,
      initiativeDesc: siteData.initiative.description,
      initiativeUrl: siteData.initiative.platformUrl,
      showAbout: siteData.sectionVisibility.about,
      showPortfolio: siteData.sectionVisibility.portfolio,
      showLearning: siteData.sectionVisibility.learning,
      showInitiative: siteData.sectionVisibility.initiative,
      showInsights: siteData.sectionVisibility.insights,
      showSkills: siteData.sectionVisibility.skills,
    });
  }, [siteData]);

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-5 py-24 text-center text-sm text-[#687386]">
        Verifying owner session...
      </div>
    );
  }

  if (!isOwner || !ownerUid) {
    return <Navigate to="/admin/login" replace />;
  }

  const notify = (msg: string) => {
    setStatusBanner(msg);
  };

  const runAdminAction = async (
    action: () => Promise<void>,
    successMsg?: string,
    fallbackErr = 'Operation failed. Please check your connection and try again.'
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      if (successMsg) notify(successMsg);
    } catch (err) {
      notify(err instanceof Error ? err.message : fallbackErr);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncStarterCollections = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await syncStarterCollectionsToFirestore(siteData, ownerUid, mediaCache);
      notify(
        `Cloud collections synced: ${res.counts.projects} projects, ${res.counts.articles} articles, ${res.counts.loksewa} Loksewa notes, ${res.counts.nrb} NRB guides, ${res.counts.mcqs} MCQs.${
          res.warning ? ` Note: ${res.warning}` : ''
        }`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveArticle = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!artTitle.trim() || !artBody.trim()) {
      notify('Article title and body are required.');
      return;
    }
    setBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const id = editingArticleId || `art-${Date.now().toString(36)}`;
      const record: CmsArticle = {
        id,
        slug: slugifyText(artTitle),
        section: artSection,
        title: artTitle.trim(),
        subtitle: artSubtitle.trim(),
        category: artCategory,
        tags: artTags.split(',').map((t) => t.trim()).filter(Boolean),
        featuredImage: artImage,
        excerpt: artExcerpt.trim() || artBody.slice(0, 180),
        body: artBody,
        references: artRefLabel.trim() && artRefUrl.trim() ? [{ label: artRefLabel.trim(), url: artRefUrl.trim() }] : [],
        authorName: siteData.name,
        publishedDate: today,
        updatedDateLabel: today,
        readTime: estimateReadTime(artBody),
        status: artStatus,
        publishAt: artPublishAt,
        featured: artFeatured,
        seoTitle: artSeoTitle.trim() || artTitle.trim(),
        seoDescription: artSeoDesc.trim() || artExcerpt.trim(),
      };
      await upsertArticleRecord(record, ownerUid, mediaCache, Boolean(editingArticleId));
      setEditingArticleId(null);
      setArtTitle('');
      setArtSubtitle('');
      setArtExcerpt('');
      setArtBody('');
      setArtTags('');
      setArtImage('');
      setArtSeoTitle('');
      setArtSeoDesc('');
      notify(`Saved article "${record.title}" (${record.status}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save article.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLoksewa = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!lokTitle.trim() || !lokContent.trim()) {
      notify('Title and content are required for Loksewa notes.');
      return;
    }
    setBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const id = editingLokId || `lok-${Date.now().toString(36)}`;
      const note: LoksewaNote = {
        id,
        slug: slugifyText(lokTitle),
        subject: lokSubject,
        topic: lokTopic.trim() || lokSubject,
        noteType: lokType,
        title: lokTitle.trim(),
        questionPrompt: lokPrompt.trim(),
        summary: lokSummary.trim() || lokContent.slice(0, 180),
        content: lokContent,
        keyTakeaways: lokTakeaways.split('\n').map((l) => l.trim()).filter(Boolean),
        references: [],
        publishedDate: today,
        updatedDateLabel: today,
        status: lokStatus,
      };
      await upsertLoksewaRecord(note, ownerUid, Boolean(editingLokId));
      setEditingLokId(null);
      setLokTitle('');
      setLokTopic('');
      setLokPrompt('');
      setLokSummary('');
      setLokContent('');
      setLokTakeaways('');
      notify(`Saved Loksewa note "${note.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save Loksewa note.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNrb = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!nrbTitle.trim() || !nrbContent.trim()) {
      notify('NRB note title and content are required.');
      return;
    }
    setBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const id = editingNrbId || `nrb-${Date.now().toString(36)}`;
      const note: NrbNote = {
        id,
        slug: slugifyText(nrbTitle),
        category: nrbCategory,
        title: nrbTitle.trim(),
        summary: nrbSummary.trim() || nrbContent.slice(0, 180),
        content: nrbContent,
        contentClassification: nrbClass,
        officialSources:
          nrbSourceLabel.trim() && nrbSourceUrl.trim()
            ? [{ label: nrbSourceLabel.trim(), url: nrbSourceUrl.trim() }]
            : [],
        publishedDate: today,
        updatedDateLabel: today,
        status: nrbStatus,
      };
      await upsertNrbRecord(note, ownerUid, Boolean(editingNrbId));
      setEditingNrbId(null);
      setNrbTitle('');
      setNrbSummary('');
      setNrbContent('');
      notify(`Saved NRB & Banking guide "${note.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save NRB guide.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProject = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!projTitle.trim()) {
      notify('Project title is required.');
      return;
    }
    setBusy(true);
    try {
      const id = editingProjId || `proj-${Date.now().toString(36)}`;
      const item: PortfolioProject = {
        id,
        slug: slugifyText(projTitle),
        title: projTitle.trim(),
        category: projCategory,
        shortDescription: projShortDesc.trim(),
        fullBrief: projBrief.trim() || projShortDesc.trim(),
        clientLabel: 'Selected Work',
        yearLabel: projYear.trim() || '2026',
        deliverables: projTools.trim(),
        tools: projTools.split(',').map((t) => t.trim()).filter(Boolean),
        imageUrl: projImage,
        galleryImages: projGallery,
        thumbnailMode: projGallery.length > 0 ? 'collage' : 'single',
        thumbnailRatio: projRatio,
        externalUrl: projExternal.trim(),
        featured: projFeatured,
        sortOrder: editingProjId ? projects.findIndex((p) => p.id === editingProjId) : 0,
      };
      await upsertProjectRecord(item, ownerUid, mediaCache, Boolean(editingProjId), 0);
      setEditingProjId(null);
      setProjTitle('');
      setProjShortDesc('');
      setProjBrief('');
      setProjImage('');
      setProjGallery([]);
      setProjExternal('');
      notify(`Saved portfolio work "${item.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveResource = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!resTitle.trim()) {
      notify('Resource title is required.');
      return;
    }
    setBusy(true);
    try {
      const id = `res-${Date.now().toString(36)}`;
      const item: StudyResource = {
        id,
        title: resTitle.trim(),
        description: resDesc.trim(),
        category: resCat,
        subjectArea: resSubject.trim() || 'General',
        fileName: resFileName || `${slugifyText(resTitle)}.txt`,
        sizeLabel: resSizeLabel || 'Guide',
        mediaRef: resMediaRef,
        uploadedAt: new Date().toISOString().slice(0, 10),
        status: 'published',
      };
      await upsertResourceRecord(item, ownerUid, mediaCache, false);
      setResTitle('');
      setResDesc('');
      setResFileName('');
      setResSizeLabel('');
      setResMediaRef('');
      notify(`Published resource "${item.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save resource.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMcq = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!mcqQuestion.trim() || !mcqOpt0.trim() || !mcqOpt1.trim()) {
      notify('Question and answer options are required.');
      return;
    }
    setBusy(true);
    try {
      const id = editingMcqId || `mcq-${Date.now().toString(36)}`;
      const qItem: McqQuestion = {
        id,
        topic: mcqTopic,
        difficulty: mcqDiff,
        question: mcqQuestion.trim(),
        options: [
          mcqOpt0.trim(),
          mcqOpt1.trim(),
          mcqOpt2.trim() || 'Option C',
          mcqOpt3.trim() || 'Option D',
        ],
        correctIndex: mcqCorrect,
        explanation: mcqExplanation.trim(),
        referenceLabel: mcqRef.trim(),
        status: 'published',
      };
      await upsertMcqRecord(qItem, ownerUid, Boolean(editingMcqId));
      void postServerAuditEvent('mcq_record_updated', qItem.id, 'PASS', {
        isEdit: Boolean(editingMcqId),
      });
      setEditingMcqId(null);
      setMcqQuestion('');
      setMcqOpt0('');
      setMcqOpt1('');
      setMcqOpt2('');
      setMcqOpt3('');
      setMcqExplanation('');
      setMcqRef('');
      notify('Saved MCQ question to live bank (public projection & private answer key synced).');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save MCQ.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSiteData({
      ...siteData,
      name: settingsForm.name.trim() || siteData.name,
      tagline: settingsForm.tagline.trim(),
      heroBadge: settingsForm.heroBadge.trim(),
      heroIntro: settingsForm.heroIntro.trim(),
      brandStatement: settingsForm.brandStatement.trim(),
      sectionVisibility: {
        ...siteData.sectionVisibility,
        about: settingsForm.showAbout,
        portfolio: settingsForm.showPortfolio,
        learning: settingsForm.showLearning,
        initiative: settingsForm.showInitiative,
        insights: settingsForm.showInsights,
        skills: settingsForm.showSkills,
      },
      initiative: {
        ...siteData.initiative,
        name: settingsForm.initiativeName.trim() || 'Banking Tayari Nepal',
        description: settingsForm.initiativeDesc.trim(),
        platformUrl: getSafeExternalUrl(settingsForm.initiativeUrl),
      },
      socials: {
        ...siteData.socials,
        email: settingsForm.email.trim(),
        location: settingsForm.location.trim(),
        behance: getSafeExternalUrl(settingsForm.behance),
        linkedin: getSafeExternalUrl(settingsForm.linkedin),
        youtube: getSafeExternalUrl(settingsForm.youtube),
        github: getSafeExternalUrl(settingsForm.github),
      },
      about: {
        ...siteData.about,
        educationPlaceholder: settingsForm.education,
        personalJourney: settingsForm.journey,
        experienceSummary: settingsForm.experience,
        designExpertise: settingsForm.designExpertise,
        financeFocus: settingsForm.financeFocus,
        loksewaJourney: settingsForm.loksewaJourney,
        visionGoals: settingsForm.visionGoals,
      },
    });
    appendAdminAuditEntry('Site Settings Updated', 'Identity & Safe Social URLs', 'PASS');
    void postServerAuditEvent('site_settings_updated', 'Identity & Safe Social URLs', 'PASS');
    notify('Saved Brand Identity, Featured Initiative, Section Toggles, and Social Links.');
  };

  const unreadMessagesCount = messages.filter((m) => !m.isRead).length;
  const publishedArticlesCount = articles.filter((a) => a.status === 'published').length;
  const draftArticlesCount = articles.filter((a) => a.status !== 'published').length;

  return (
    <div className="bg-[var(--surface-soft)] dark:bg-[#071021] min-h-[85vh] py-8 lg:py-10 transition-colors">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-6">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              Verified Owner Workspace
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Admin CMS Dashboard
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncStarterCollections()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[var(--brand-primary)] dark:text-white bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] rounded-md transition-colors"
            >
              <Database className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>{busy ? 'Syncing...' : 'Sync Starter Collections'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenLegacyStudio('theme')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Theme &amp; Custom Pages</span>
            </button>
          </div>
        </div>

        {statusBanner && (
          <div className="p-3.5 rounded-md bg-white dark:bg-[#0B1933] border border-[var(--brand-accent)]/50 text-xs font-medium flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-[var(--brand-primary)] dark:text-white">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              {statusBanner}
            </span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[#687386] hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Mobile Navigation Tabs (< lg) */}
        <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const badgeCount = tab.key === 'messages' ? unreadMessagesCount : 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => switchTab(tab.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab.key
                    ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                    : 'bg-white dark:bg-[#0B1933] text-[#687386] dark:text-slate-300 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                {badgeCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] tabular-nums">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Desktop Sidebar + Workspace Grid */}
        <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-8 lg:items-start">
          <aside
            aria-label="Admin Sidebar Navigation"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="hidden lg:block sticky top-24 p-3 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
          >
            {(['Workspace', 'Content', 'System'] as const).map((groupName) => (
              <div key={groupName} className="space-y-1">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#687386] dark:text-slate-400">
                  {groupName}
                </div>
                {TABS.filter((t) => t.group === groupName).map((tab) => {
                  const Icon = tab.icon;
                  const badgeCount = tab.key === 'messages' ? unreadMessagesCount : 0;
                  const isActive = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => switchTab(tab.key)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold rounded-md text-left transition-colors ${
                        isActive
                          ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                          : 'text-[#687386] dark:text-slate-300 hover:bg-[var(--surface-soft)] dark:hover:bg-[#071021] hover:text-[var(--brand-primary)] dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{tab.label}</span>
                      </span>
                      {badgeCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] tabular-nums shrink-0">
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          <div className="min-w-0 space-y-6">
        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Total Articles', val: articles.length, sub: `${publishedArticlesCount} published · ${draftArticlesCount} draft`, tab: 'articles' as AdminTabKey },
                { label: 'Portfolio Works', val: projects.length, sub: `${projects.filter((p) => p.featured).length} featured on Home`, tab: 'portfolio' as AdminTabKey },
                { label: 'Loksewa Notes', val: loksewaNotes.length, sub: 'Notes & Model Answers', tab: 'loksewa' as AdminTabKey },
                { label: 'NRB & Banking', val: nrbNotes.length, sub: 'Guides & References', tab: 'nrb' as AdminTabKey },
                { label: 'Study Resources', val: resources.length, sub: 'PDFs & Templates', tab: 'resources' as AdminTabKey },
                { label: 'MCQ Questions', val: mcqs.length, sub: 'Interactive Quiz Bank', tab: 'mcqs' as AdminTabKey },
                { label: 'Contact Messages', val: messages.length, sub: `${unreadMessagesCount} unread`, tab: 'messages' as AdminTabKey },
                { label: 'Backup & Restore', val: 'JSON', sub: 'Download backup & verify', tab: 'backup' as AdminTabKey },
              ].map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={() => switchTab(stat.tab)}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-5 text-left bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 hover:border-[var(--brand-accent)] transition-colors"
                >
                  <div className="text-xs text-[#687386] dark:text-slate-400">{stat.label}</div>
                  <div className="mt-1 text-2xl font-extrabold text-[var(--brand-primary)] dark:text-white tabular-nums">
                    {stat.val}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--brand-accent)]">{stat.sub}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB: VISITOR ANALYTICS */}
        {activeTab === 'analytics' && (
          <AdminAnalyticsPanel
            publishedArticlesCount={publishedArticlesCount}
            publishedProjectsCount={projects.length}
            publishedLoksewaCount={loksewaNotes.filter((n) => n.status === 'published').length}
            publishedNrbCount={nrbNotes.filter((n) => n.status === 'published').length}
            publishedResourcesCount={resources.filter((r) => r.status === 'published').length}
            publishedMcqsCount={mcqs.filter((q) => q.status === 'published').length}
          />
        )}

        {/* TAB: BACKUP & RESTORE */}
        {activeTab === 'backup' && (
          <AdminSecurityBackupPanel
            ownerUid={ownerUid}
            siteData={siteData}
            projects={projects}
            articles={articles}
            loksewaNotes={loksewaNotes}
            nrbNotes={nrbNotes}
            resources={resources}
            mcqs={mcqs}
            messages={messages}
            mediaCache={mediaCache}
            onNotify={notify}
          />
        )}

        {/* TAB: ARTICLES & KNOWLEDGE HUB */}
        {activeTab === 'articles' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleSaveArticle(e)}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="lg:col-span-7 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">
                  {editingArticleId ? 'Edit Publication' : 'Create Blog / Knowledge Article'}
                </h2>
                {editingArticleId && (
                  <button
                    type="button"
                    onClick={() => setEditingArticleId(null)}
                    className="text-xs text-[#687386] hover:underline"
                  >
                    New Draft
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Section</label>
                  <select
                    value={artSection}
                    onChange={(e) => {
                      const next = e.target.value as 'blog' | 'knowledge';
                      setArtSection(next);
                      setArtCategory(next === 'knowledge' ? KNOWLEDGE_TOPICS[0] : BLOG_CATEGORIES[0]);
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="blog">Blog &amp; Publications</option>
                    <option value="knowledge">Knowledge Hub</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={artCategory}
                    onChange={(e) => setArtCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    {(artSection === 'knowledge' ? KNOWLEDGE_TOPICS : BLOG_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Status</label>
                  <select
                    value={artStatus}
                    onChange={(e) =>
                      setArtStatus(e.target.value as 'draft' | 'published' | 'scheduled')
                    }
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={artTitle}
                onChange={(e) => setArtTitle(e.target.value)}
                placeholder="Article Title"
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />

              <input
                type="text"
                value={artSubtitle}
                onChange={(e) => setArtSubtitle(e.target.value)}
                placeholder="Subtitle (optional)"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={artTags}
                  onChange={(e) => setArtTags(e.target.value)}
                  placeholder="Tags (comma-separated)"
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                {artStatus === 'scheduled' && (
                  <input
                    type="date"
                    value={artPublishAt}
                    onChange={(e) => setArtPublishAt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onOpenImageCropper({
                      title: 'Article Featured Image (16:9)',
                      imageUrl: artImage || null,
                      aspectRatio: 16 / 9,
                      onSave: (url) => setArtImage(url),
                    })
                  }
                  className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)]"
                >
                  {artImage ? 'Change / Crop Cover Image' : 'Upload Cover Image'}
                </button>
                {artImage && (
                  <button
                    type="button"
                    onClick={() => setArtImage('')}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    Remove Cover Image
                  </button>
                )}
                <label className="inline-flex items-center gap-1.5 text-xs ml-auto">
                  <input
                    type="checkbox"
                    checked={artFeatured}
                    onChange={(e) => setArtFeatured(e.target.checked)}
                  />
                  Featured Article
                </label>
              </div>

              <textarea
                rows={2}
                value={artExcerpt}
                onChange={(e) => setArtExcerpt(e.target.value)}
                placeholder="Short Excerpt / Summary"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />

              <textarea
                rows={8}
                value={artBody}
                onChange={(e) => setArtBody(e.target.value)}
                placeholder="Full article body (use ## Heading and - Bullet points cleanly)..."
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={artRefLabel}
                  onChange={(e) => setArtRefLabel(e.target.value)}
                  placeholder="Reference Source Label (optional)"
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="url"
                  value={artRefUrl}
                  onChange={(e) => setArtRefUrl(e.target.value)}
                  placeholder="Reference URL (https://...)"
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <input
                  type="text"
                  value={artSeoTitle}
                  onChange={(e) => setArtSeoTitle(e.target.value)}
                  placeholder="SEO Title (optional)"
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={artSeoDesc}
                  onChange={(e) => setArtSeoDesc(e.target.value)}
                  placeholder="SEO Description (optional)"
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{editingArticleId ? 'Update Article' : 'Save Article'}</span>
              </button>
            </form>

            <div className="lg:col-span-5 space-y-3">
              <div className="text-xs font-semibold text-[#687386]">
                Existing Articles ({articles.length})
              </div>
              {articles.map((art) => (
                <div
                  key={art.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--brand-accent)] font-semibold">
                      {art.section.toUpperCase()} · {art.status.toUpperCase()} · {art.category}
                    </div>
                    <div className="text-sm font-bold truncate">{art.title}</div>
                    <div className="text-xs text-[#687386] truncate">/blog/{art.slug}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArticleId(art.id);
                        setArtSection(art.section);
                        setArtTitle(art.title);
                        setArtSubtitle(art.subtitle);
                        setArtCategory(art.category);
                        setArtTags(art.tags.join(', '));
                        setArtExcerpt(art.excerpt);
                        setArtBody(art.body);
                        setArtImage(art.featuredImage);
                        setArtStatus(art.status);
                        setArtPublishAt(art.publishAt);
                        setArtFeatured(art.featured);
                        setArtSeoTitle(art.seoTitle);
                        setArtSeoDesc(art.seoDescription);
                      }}
                      aria-label={`Edit ${art.title}`}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)]"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAdminAction(
                          () => deleteCollectionDoc(COLLECTIONS.articles, art.id),
                          `Deleted "${art.title}".`
                        )
                      }
                      aria-label={`Delete ${art.title}`}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 hover:border-rose-400 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: LOKSEWA NOTES */}
        {activeTab === 'loksewa' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleSaveLoksewa(e)}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="lg:col-span-7 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold">
                {editingLokId ? 'Edit Loksewa Note / Answer' : 'Publish Loksewa Note or Model Answer'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={lokSubject}
                  onChange={(e) => setLokSubject(e.target.value)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {LOKSEWA_SUBJECTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={lokType}
                  onChange={(e) => setLokType(e.target.value as LoksewaNoteType)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="note">Topic Study Note</option>
                  <option value="model_answer_5">5-Mark Model Answer</option>
                  <option value="model_answer_10">10-Mark Model Answer</option>
                  <option value="practice_question">Practice Question</option>
                </select>
                <select
                  value={lokStatus}
                  onChange={(e) => setLokStatus(e.target.value as 'draft' | 'published')}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <input
                type="text"
                value={lokTopic}
                onChange={(e) => setLokTopic(e.target.value)}
                placeholder="Syllabus Topic (e.g., Part 3 Fundamental Rights)"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <input
                type="text"
                value={lokTitle}
                onChange={(e) => setLokTitle(e.target.value)}
                placeholder="Note or Answer Title"
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <textarea
                rows={2}
                value={lokPrompt}
                onChange={(e) => setLokPrompt(e.target.value)}
                placeholder="Exam Question Prompt (for 5/10-mark answers)"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <textarea
                rows={7}
                value={lokContent}
                onChange={(e) => setLokContent(e.target.value)}
                placeholder="Structured study note or model answer content..."
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <textarea
                rows={2}
                value={lokTakeaways}
                onChange={(e) => setLokTakeaways(e.target.value)}
                placeholder="Revision Takeaways (one per line)"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
              >
                {editingLokId ? 'Update Loksewa Note' : 'Save Loksewa Note'}
              </button>
            </form>

            <div className="lg:col-span-5 space-y-3">
              {loksewaNotes.map((n) => (
                <div
                  key={n.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--brand-accent)] font-semibold">
                      {n.subject} · {n.noteType}
                    </div>
                    <div className="text-sm font-bold truncate">{n.title}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLokId(n.id);
                        setLokSubject(n.subject);
                        setLokTopic(n.topic);
                        setLokType(n.noteType);
                        setLokTitle(n.title);
                        setLokPrompt(n.questionPrompt);
                        setLokSummary(n.summary);
                        setLokContent(n.content);
                        setLokTakeaways(n.keyTakeaways.join('\n'));
                        setLokStatus(n.status);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAdminAction(
                          () => deleteCollectionDoc(COLLECTIONS.loksewa, n.id),
                          `Deleted "${n.title}".`
                        )
                      }
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: NRB & BANKING */}
        {activeTab === 'nrb' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleSaveNrb(e)}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="lg:col-span-7 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold">
                {editingNrbId ? 'Edit NRB & Banking Note' : 'Publish Banking & NRB Study Guide'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={nrbCategory}
                  onChange={(e) => setNrbCategory(e.target.value)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {NRB_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={nrbClass}
                  onChange={(e) => setNrbClass(e.target.value as NrbClassification)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="educational_note">Educational Note</option>
                  <option value="official_reference">Official Publication Summary</option>
                </select>
                <select
                  value={nrbStatus}
                  onChange={(e) => setNrbStatus(e.target.value as 'draft' | 'published')}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
              <input
                type="text"
                value={nrbTitle}
                onChange={(e) => setNrbTitle(e.target.value)}
                placeholder="Guide Title"
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <textarea
                rows={7}
                value={nrbContent}
                onChange={(e) => setNrbContent(e.target.value)}
                placeholder="Banking study guide content..."
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={nrbSourceLabel}
                  onChange={(e) => setNrbSourceLabel(e.target.value)}
                  placeholder="Official Source Label"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="url"
                  value={nrbSourceUrl}
                  onChange={(e) => setNrbSourceUrl(e.target.value)}
                  placeholder="https://www.nrb.org.np/"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
              >
                {editingNrbId ? 'Update NRB Note' : 'Save NRB Note'}
              </button>
            </form>

            <div className="lg:col-span-5 space-y-3">
              {nrbNotes.map((n) => (
                <div
                  key={n.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--brand-accent)] font-semibold">
                      {n.category}
                    </div>
                    <div className="text-sm font-bold truncate">{n.title}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNrbId(n.id);
                        setNrbCategory(n.category);
                        setNrbTitle(n.title);
                        setNrbSummary(n.summary);
                        setNrbContent(n.content);
                        setNrbClass(n.contentClassification);
                        setNrbStatus(n.status);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAdminAction(
                          () => deleteCollectionDoc(COLLECTIONS.nrb, n.id),
                          `Deleted "${n.title}".`
                        )
                      }
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: PORTFOLIO */}
        {activeTab === 'portfolio' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleSaveProject(e)}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="lg:col-span-6 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold">
                {editingProjId ? 'Edit Portfolio Work' : 'Add Creative Portfolio Work'}
              </h2>
              <input
                type="text"
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project Title"
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={projCategory}
                  onChange={(e) => setProjCategory(e.target.value as ProjectCategory)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {[
                    'Graphic Design',
                    'Logo and Branding',
                    'Social Media Design',
                    'Advertising Design',
                    'Print Design',
                    'Data Visualization',
                    'Video Editing',
                    'Digital Content Creation',
                    ...PROJECT_CATEGORIES,
                  ].map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <select
                  value={projRatio}
                  onChange={(e) => setProjRatio(e.target.value as ImageRatioOption)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="4:3">4:3 Standard</option>
                  <option value="6:7">6:7 Portrait (6x7)</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Wide</option>
                </select>
                <input
                  type="text"
                  value={projYear}
                  onChange={(e) => setProjYear(e.target.value)}
                  placeholder="Year (e.g. 2026)"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onOpenImageCropper({
                      title: `Crop Cover (${projRatio})`,
                      imageUrl: projImage || null,
                      aspectRatio: IMAGE_RATIO_VALUES[projRatio],
                      onSave: (url) => setProjImage(url),
                    })
                  }
                  className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)]"
                >
                  {projImage ? 'Edit Cover Image' : 'Upload & Crop Cover Image'}
                </button>
                <label className="px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer hover:border-[var(--brand-accent)]">
                  + Add Gallery Images
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      void (async () => {
                        const urls: string[] = [];
                        for (const f of files.slice(0, 12)) {
                          try {
                            urls.push(await fileToLightweightDataUrl(f));
                          } catch (err) {
                            notify(err instanceof Error ? err.message : `Skipped invalid image: ${f.name}`);
                          }
                        }
                        if (urls.length > 0) {
                          setProjGallery((prev) => [...prev, ...urls].slice(0, 12));
                        }
                      })();
                      e.target.value = '';
                    }}
                  />
                </label>
                {projImage && (
                  <button
                    type="button"
                    onClick={() => setProjImage('')}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    Delete Cover Image
                  </button>
                )}
              </div>

              {projGallery.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {projGallery.map((g, i) => (
                    <div key={i} className="relative w-16 h-16 rounded border border-slate-200 overflow-hidden">
                      <img src={g} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setProjGallery((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="absolute top-0.5 right-0.5 bg-rose-600 text-white rounded px-1 text-[10px]"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <input
                type="text"
                value={projShortDesc}
                onChange={(e) => setProjShortDesc(e.target.value)}
                placeholder="Short Description"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <textarea
                rows={3}
                value={projBrief}
                onChange={(e) => setProjBrief(e.target.value)}
                placeholder="Detailed Creative Brief"
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={projTools}
                  onChange={(e) => setProjTools(e.target.value)}
                  placeholder="Tools used (comma-separated)"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="url"
                  value={projExternal}
                  onChange={(e) => setProjExternal(e.target.value)}
                  placeholder="Behance URL (optional)"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={projFeatured}
                  onChange={(e) => setProjFeatured(e.target.checked)}
                />
                Feature on Homepage (max 3 shown on Home)
              </label>

              <div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
                >
                  {editingProjId ? 'Update Project' : 'Save Project'}
                </button>
              </div>
            </form>

            <div className="lg:col-span-6 space-y-3">
              {projects.map((p) => (
                <div
                  key={p.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--brand-accent)] font-semibold">
                      {p.featured ? 'FEATURED · ' : ''}
                      {p.category} · {p.thumbnailRatio || '4:3'}
                    </div>
                    <div className="text-sm font-bold truncate">{p.title}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProjId(p.id);
                        setProjTitle(p.title);
                        setProjCategory(p.category);
                        setProjShortDesc(p.shortDescription);
                        setProjBrief(p.fullBrief);
                        setProjTools((p.tools || []).join(', ') || p.deliverables);
                        setProjYear(p.yearLabel);
                        setProjRatio(p.thumbnailRatio || '4:3');
                        setProjImage(p.imageUrl);
                        setProjGallery(p.galleryImages || []);
                        setProjFeatured(Boolean(p.featured));
                        setProjExternal(p.externalUrl || '');
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAdminAction(
                          () => deleteCollectionDoc(COLLECTIONS.projects, p.id),
                          `Deleted "${p.title}".`
                        )
                      }
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: RESOURCES */}
        {activeTab === 'resources' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleSaveResource(e)}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="lg:col-span-6 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold">Upload / Publish Study Resource</h2>
              <input
                type="text"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="Resource Title"
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={resCat}
                  onChange={(e) => setResCat(e.target.value as ResourceCategory)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={resSubject}
                  onChange={(e) => setResSubject(e.target.value)}
                  placeholder="Subject Area"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <textarea
                rows={3}
                value={resDesc}
                onChange={(e) => setResDesc(e.target.value)}
                placeholder="Brief summary of study material..."
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{resFileName ? `Selected: ${resFileName}` : 'Attach PDF / File (< 650 KB)'}</span>
                <input
                  type="file"
                  accept=".pdf,.txt,.doc,.docx,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void (async () => {
                      try {
                        const check = await validateDocumentFile(file, { allowRasterImages: true });
                        if (!check.valid) {
                          notify(check.error || 'Unsupported study resource file.');
                          return;
                        }
                        const dataUrl = await readFileAsDataUrl(file);
                        setResFileName(check.sanitizedName);
                        setResSizeLabel(formatBytes(file.size));
                        setResMediaRef(dataUrl);
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Unable to read selected file.');
                      }
                    })();
                    e.target.value = '';
                  }}
                />
              </label>
              <div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
                >
                  Publish Study Resource
                </button>
              </div>
            </form>

            <div className="lg:col-span-6 space-y-3">
              {resources.map((r) => (
                <div
                  key={r.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--brand-accent)] font-semibold">
                      {r.category} · {r.sizeLabel}
                    </div>
                    <div className="text-sm font-bold truncate">{r.title}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAdminAction(
                        () => deleteCollectionDoc(COLLECTIONS.resources, r.id),
                        `Deleted "${r.title}".`
                      )
                    }
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: MCQ BANK */}
        {activeTab === 'mcqs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleSaveMcq(e)}
              style={{ borderRadius: 'var(--radius-card)' }}
              className="lg:col-span-6 p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-bold">
                {editingMcqId ? 'Edit MCQ Question' : 'Add Practice MCQ'}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={mcqTopic}
                  onChange={(e) => setMcqTopic(e.target.value)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  {MCQ_TOPICS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <select
                  value={mcqDiff}
                  onChange={(e) => setMcqDiff(e.target.value as McqDifficulty)}
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value="basic">Basic</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="exam_level">Exam Level</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={mcqQuestion}
                onChange={(e) => setMcqQuestion(e.target.value)}
                placeholder="Question prompt..."
                className="w-full px-3.5 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={mcqOpt0}
                  onChange={(e) => setMcqOpt0(e.target.value)}
                  placeholder="Option A"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={mcqOpt1}
                  onChange={(e) => setMcqOpt1(e.target.value)}
                  placeholder="Option B"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={mcqOpt2}
                  onChange={(e) => setMcqOpt2(e.target.value)}
                  placeholder="Option C"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
                <input
                  type="text"
                  value={mcqOpt3}
                  onChange={(e) => setMcqOpt3(e.target.value)}
                  placeholder="Option D"
                  className="px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold">Correct Answer:</span>
                {[0, 1, 2, 3].map((idx) => (
                  <label key={idx} className="inline-flex items-center gap-1">
                    <input
                      type="radio"
                      name="mcq-correct"
                      checked={mcqCorrect === idx}
                      onChange={() => setMcqCorrect(idx)}
                    />
                    {String.fromCharCode(65 + idx)}
                  </label>
                ))}
              </div>

              <textarea
                rows={2}
                value={mcqExplanation}
                onChange={(e) => setMcqExplanation(e.target.value)}
                placeholder="Explanation shown after answering..."
                className="w-full px-3.5 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <input
                type="text"
                value={mcqRef}
                onChange={(e) => setMcqRef(e.target.value)}
                placeholder="Reference (e.g. NRB Act 2058)"
                className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md"
              >
                {editingMcqId ? 'Update MCQ' : 'Save MCQ'}
              </button>
            </form>

            <div className="lg:col-span-6 space-y-3">
              {mcqs.map((q) => (
                <div
                  key={q.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className="p-4 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--brand-accent)] font-semibold">
                      {q.topic} · Answer {String.fromCharCode(65 + q.correctIndex)}
                    </div>
                    <div className="text-sm font-bold line-clamp-2">{q.question}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMcqId(q.id);
                        setMcqTopic(q.topic);
                        setMcqDiff(q.difficulty);
                        setMcqQuestion(q.question);
                        setMcqOpt0(q.options[0] || '');
                        setMcqOpt1(q.options[1] || '');
                        setMcqOpt2(q.options[2] || '');
                        setMcqOpt3(q.options[3] || '');
                        setMcqCorrect(q.correctIndex);
                        setMcqExplanation(q.explanation);
                        setMcqRef(q.referenceLabel);
                      }}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAdminAction(async () => {
                          await deleteMcqRecord(q.id);
                          void postServerAuditEvent('mcq_record_deleted', q.id, 'PASS');
                        }, 'Deleted MCQ question and answer key.')
                      }
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'student-mcq' && <AdminQuizRecordsPanel />}

        {/* TAB: MESSAGES INBOX */}
        {activeTab === 'messages' && (
          <div className="space-y-4">
            {messages.length === 0 ? (
              <div className="p-12 text-center bg-white dark:bg-[#0B1933] border border-slate-200 dark:border-slate-800 rounded-lg text-sm text-[#687386]">
                No contact inquiries received yet.
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  style={{ borderRadius: 'var(--radius-card)' }}
                  className={`p-6 bg-white dark:bg-[#0B1933] border ${
                    msg.isRead
                      ? 'border-slate-200/80 dark:border-slate-800'
                      : 'border-[var(--brand-accent)]'
                  } space-y-3`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-[#687386] dark:text-slate-400">
                      <span className="font-bold text-[var(--brand-primary)] dark:text-white">
                        {msg.senderName}
                      </span>{' '}
                      ({msg.senderEmail}) · {msg.inquiryType} · {msg.createdAtLabel}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAdminAction(
                            () => markContactMessageRead(msg.id, !msg.isRead),
                            msg.isRead ? 'Marked inquiry unread.' : 'Marked inquiry read.'
                          )
                        }
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:border-[var(--brand-accent)] disabled:opacity-50"
                      >
                        {msg.isRead ? 'Mark Unread' : 'Mark Read'}
                      </button>
                      <a
                        href={getSafeMailtoUrl(msg.senderEmail, `Re: ${msg.subject}`)}
                        className="px-2.5 py-1 bg-[var(--brand-accent)] text-white rounded font-semibold"
                      >
                        Reply
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAdminAction(
                            () => deleteCollectionDoc(COLLECTIONS.messages, msg.id),
                            'Deleted contact inquiry.'
                          )
                        }
                        className="p-1.5 text-rose-600 disabled:opacity-50"
                        aria-label="Delete message"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-[var(--brand-primary)] dark:text-white">
                    {msg.subject}
                  </div>
                  <p className="text-sm text-[#687386] dark:text-slate-300 whitespace-pre-wrap">
                    {msg.message}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: SITE SETTINGS */}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-6 sm:p-8 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-5 max-w-4xl"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold">Brand Identity, About Dossier &amp; Socials</h2>
              <button
                type="button"
                onClick={() => onOpenLegacyStudio('theme')}
                className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
              >
                Open Visual Theme &amp; CV Customizer →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Display Name</label>
                <input
                  type="text"
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tagline</label>
                <input
                  type="text"
                  value={settingsForm.tagline}
                  onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Hero Eyebrow Label</label>
              <input
                type="text"
                value={settingsForm.heroBadge}
                onChange={(e) => setSettingsForm({ ...settingsForm, heroBadge: e.target.value })}
                placeholder="DESIGNER · LEARNER · RESEARCH ENTHUSIAST"
                className="w-full px-3 py-2 text-xs font-mono bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Hero Supporting Statement</label>
              <textarea
                rows={2}
                value={settingsForm.heroIntro}
                onChange={(e) => setSettingsForm({ ...settingsForm, heroIntro: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Contact Email</label>
                <input
                  type="email"
                  value={settingsForm.email}
                  onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Location</label>
                <input
                  type="text"
                  value={settingsForm.location}
                  onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Behance URL</label>
                <input
                  type="url"
                  value={settingsForm.behance}
                  onChange={(e) => setSettingsForm({ ...settingsForm, behance: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">YouTube Channel URL</label>
                <input
                  type="url"
                  value={settingsForm.youtube}
                  onChange={(e) => setSettingsForm({ ...settingsForm, youtube: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">LinkedIn URL</label>
                <input
                  type="url"
                  value={settingsForm.linkedin}
                  onChange={(e) => setSettingsForm({ ...settingsForm, linkedin: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">GitHub URL</label>
                <input
                  type="url"
                  value={settingsForm.github}
                  onChange={(e) => setSettingsForm({ ...settingsForm, github: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>

            {/* Featured Initiative Settings */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white">
                Featured Initiative (Banking Tayari Nepal)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Initiative Title</label>
                  <input
                    type="text"
                    value={settingsForm.initiativeName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, initiativeName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Platform Link URL (Optional)</label>
                  <input
                    type="url"
                    value={settingsForm.initiativeUrl}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, initiativeUrl: e.target.value })
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Initiative Description</label>
                <textarea
                  rows={2}
                  value={settingsForm.initiativeDesc}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, initiativeDesc: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>

            {/* Homepage Section Toggles */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white">
                Homepage Section Visibility
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {(
                  [
                    ['showAbout', 'About Preview'],
                    ['showPortfolio', 'Creative Works'],
                    ['showLearning', 'Learning Beyond Design'],
                    ['showInitiative', 'Banking Tayari Nepal'],
                    ['showInsights', 'Insights & Perspectives'],
                    ['showSkills', 'Skills & Tools'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="inline-flex items-center gap-2 p-2.5 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={settingsForm[key]}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, [key]: e.target.checked })
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Academic Education (Factual Details)</label>
              <textarea
                rows={2}
                value={settingsForm.education}
                onChange={(e) => setSettingsForm({ ...settingsForm, education: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Personal Journey</label>
              <textarea
                rows={2}
                value={settingsForm.journey}
                onChange={(e) => setSettingsForm({ ...settingsForm, journey: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Graphic Design Expertise</label>
                <textarea
                  rows={2}
                  value={settingsForm.designExpertise}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, designExpertise: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Finance &amp; Banking Focus</label>
                <textarea
                  rows={2}
                  value={settingsForm.financeFocus}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, financeFocus: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Personal Vision &amp; Goals</label>
              <textarea
                rows={2}
                value={settingsForm.visionGoals}
                onChange={(e) => setSettingsForm({ ...settingsForm, visionGoals: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-700 rounded-md"
              />
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
            >
              Save Site Settings
            </button>
          </form>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}
