export type ProjectCategory =
  | 'Brand Identity & Logo Design'
  | 'Social Media Campaign Design'
  | 'Brochure & Print Design'
  | 'Infographics & Data Visualization';

export type ArticleCategory =
  | 'Banking'
  | 'Economics'
  | 'Management'
  | 'Graphic Design'
  | 'Research & Learning';

export type DisplayFontOption =
  | 'Plus Jakarta Sans'
  | 'Outfit'
  | 'Bricolage Grotesque'
  | 'Manrope'
  | 'Playfair Display'
  | 'Fraunces'
  | 'Cormorant Garamond';

export type BodyFontOption =
  | 'DM Sans'
  | 'Plus Jakarta Sans'
  | 'Public Sans'
  | 'Manrope'
  | 'Lora'
  | 'Source Serif 4';

export type HeadingScaleOption = 'compact' | 'balanced' | 'editorial';
export type RadiusOption = 'sharp' | 'balanced' | 'soft';

export interface ThemeConfig {
  primaryColor: string;
  accentColor: string;
  softSurfaceColor: string;
  displayFont: DisplayFontOption;
  bodyFont: BodyFontOption;
  bodySizePx: number;
  lineHeight: number;
  headingTracking: number;
  headingScale: HeadingScaleOption;
  cardRadius: RadiusOption;
}

export interface ServiceItem {
  id: string;
  title: string;
  category: string;
  description: string;
  deliverables: string;
  timelineNote: string;
}

export interface CustomPageBlock {
  id: string;
  heading: string;
  body: string;
  imageUrl: string;
}

export interface CustomPage {
  id: string;
  title: string;
  navLabel: string;
  subtitle: string;
  showInNav: boolean;
  bannerImage: string;
  blocks: CustomPageBlock[];
}

export interface UploadedFileItem {
  id: string;
  name: string;
  category: string;
  sizeLabel: string;
  uploadedAt: string;
  dataUrl: string;
}

export interface SectionVisibility {
  highlights: boolean;
  portfolio: boolean;
  services: boolean;
  about: boolean;
  learning: boolean;
  initiative: boolean;
  insights: boolean;
  skills: boolean;
  files: boolean;
}

export interface HighlightItem {
  id: string;
  label: string;
  valuePlaceholder: string;
  note: string;
}

export interface PortfolioProject {
  id: string;
  title: string;
  category: ProjectCategory;
  shortDescription: string;
  fullBrief: string;
  clientLabel: string;
  yearLabel: string;
  deliverables: string;
  imageUrl: string;
}

export interface LearningTrack {
  id: string;
  title: string;
  shortDescription: string;
  focusAreas: string[];
  studyNotes: string;
}

export interface ArticleItem {
  id: string;
  title: string;
  category: ArticleCategory;
  excerpt: string;
  publishedDate: string;
  readTime: string;
  imageUrl: string;
  content: string[];
}

export interface SkillTool {
  id: string;
  code: string;
  name: string;
  focus: string;
}

export interface AboutProfile {
  introduction: string;
  educationPlaceholder: string;
  skillsSummary: string;
  interestsSummary: string;
  careerGoalsPlaceholder: string;
}

export interface SocialLinks {
  behance: string;
  youtube: string;
  linkedin: string;
  github: string;
  email: string;
}

export interface InitiativeConfig {
  name: string;
  description: string;
  platformUrl: string;
  imageUrl: string;
  pillars: {
    title: string;
    detail: string;
  }[];
}

export interface PortfolioSiteData {
  name: string;
  tagline: string;
  heroBadge: string;
  heroIntro: string;
  brandStatement: string;
  footerTagline: string;
  portraitDataUrl: string | null;
  cvFileName: string | null;
  cvDataUrl: string | null;
  theme: ThemeConfig;
  sectionVisibility: SectionVisibility;
  highlights: HighlightItem[];
  projects: PortfolioProject[];
  services: ServiceItem[];
  about: AboutProfile;
  learningTracks: LearningTrack[];
  initiative: InitiativeConfig;
  articles: ArticleItem[];
  skills: SkillTool[];
  customPages: CustomPage[];
  uploadedFiles: UploadedFileItem[];
  socials: SocialLinks;
}

export const DISPLAY_FONT_OPTIONS: { label: string; value: DisplayFontOption; style: string }[] = [
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans', style: 'Modern Corporate Sans' },
  { label: 'Outfit', value: 'Outfit', style: 'Clean Geometric Display' },
  { label: 'Bricolage Grotesque', value: 'Bricolage Grotesque', style: 'Expressive Neo-Grotesque' },
  { label: 'Manrope', value: 'Manrope', style: 'Balanced Technical Sans' },
  { label: 'Playfair Display', value: 'Playfair Display', style: 'Editorial High-Contrast Serif' },
  { label: 'Fraunces', value: 'Fraunces', style: 'Warm Literary Serif' },
  { label: 'Cormorant Garamond', value: 'Cormorant Garamond', style: 'Classic Refined Serif' },
];

export const BODY_FONT_OPTIONS: { label: string; value: BodyFontOption; style: string }[] = [
  { label: 'DM Sans', value: 'DM Sans', style: 'Crisp UI Sans' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans', style: 'Corporate Geometric' },
  { label: 'Public Sans', value: 'Public Sans', style: 'Civic Institutional Sans' },
  { label: 'Manrope', value: 'Manrope', style: 'Clean Modern Sans' },
  { label: 'Lora', value: 'Lora', style: 'Editorial Book Serif' },
  { label: 'Source Serif 4', value: 'Source Serif 4', style: 'Academic Longform Serif' },
];

export const COLOR_PALETTE_PRESETS: {
  name: string;
  primaryColor: string;
  accentColor: string;
  softSurfaceColor: string;
}[] = [
  {
    name: 'Corporate Navy & Royal Blue',
    primaryColor: '#0B1933',
    accentColor: '#1769E8',
    softSurfaceColor: '#F5F7FB',
  },
  {
    name: 'Obsidian & Cobalt',
    primaryColor: '#111827',
    accentColor: '#2563EB',
    softSurfaceColor: '#F8FAFC',
  },
  {
    name: 'Deep Forest & Emerald',
    primaryColor: '#0F2922',
    accentColor: '#0D9488',
    softSurfaceColor: '#F4F8F7',
  },
  {
    name: 'Editorial Ink & Crimson',
    primaryColor: '#18181B',
    accentColor: '#BE123C',
    softSurfaceColor: '#F9F8F9',
  },
  {
    name: 'Slate Charcoal & Amber',
    primaryColor: '#1E293B',
    accentColor: '#D97706',
    softSurfaceColor: '#F8FAFC',
  },
];

export const PROJECT_CATEGORIES: ProjectCategory[] = [
  'Brand Identity & Logo Design',
  'Social Media Campaign Design',
  'Brochure & Print Design',
  'Infographics & Data Visualization',
];

export const ARTICLE_CATEGORIES: ArticleCategory[] = [
  'Banking',
  'Economics',
  'Management',
  'Graphic Design',
  'Research & Learning',
];

export const DEFAULT_SITE_DATA: PortfolioSiteData = {
  name: 'Rishi Ram Thapa',
  tagline: 'Designing Ideas. Learning Every Day.',
  heroBadge: 'Designer · Learner · Research Enthusiast',
  heroIntro:
    "I'm Rishi Ram Thapa — a Graphic Designer and Loksewa Aspirant, passionate about creativity, knowledge and meaningful impact.",
  brandStatement:
    "I'm Rishi Ram Thapa — a Graphic Designer and dedicated learner passionate about creativity, knowledge, management, banking, economics and meaningful impact.",
  footerTagline: 'Creative Thinking. Continuous Learning. Meaningful Impact.',
  portraitDataUrl: null,
  cvFileName: null,
  cvDataUrl: null,
  theme: {
    primaryColor: '#0B1933',
    accentColor: '#1769E8',
    softSurfaceColor: '#F5F7FB',
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
    bodySizePx: 16,
    lineHeight: 1.65,
    headingTracking: -0.025,
    headingScale: 'balanced',
    cardRadius: 'balanced',
  },
  sectionVisibility: {
    highlights: true,
    portfolio: true,
    services: true,
    about: true,
    learning: true,
    initiative: true,
    insights: true,
    skills: true,
    files: true,
  },
  highlights: [
    {
      id: 'design-projects',
      label: 'Design Projects',
      valuePlaceholder: 'Selected Works Showcase',
      note: 'Identity, Print, Campaign & Data Visuals (Editable)',
    },
    {
      id: 'learning-journey',
      label: 'Learning Journey',
      valuePlaceholder: 'Loksewa & Banking Track',
      note: 'Structured Daily Preparation & Notes (Editable)',
    },
    {
      id: 'professional-interests',
      label: 'Professional Interests',
      valuePlaceholder: 'Design · Finance · Policy',
      note: 'Cross-Disciplinary Communication Focus (Editable)',
    },
    {
      id: 'continuous-improvement',
      label: 'Continuous Improvement',
      valuePlaceholder: 'Research & Skill Growth',
      note: 'Iterative Craft & Analytical Study (Editable)',
    },
  ],
  projects: [
    {
      id: 'proj-brand-identity',
      title: 'Corporate Brand System & Stationery Architecture',
      category: 'Brand Identity & Logo Design',
      shortDescription:
        'Modular monogram mark, editorial typography hierarchy, and print-ready corporate stationery guidelines.',
      fullBrief:
        'Sample portfolio entry ready for replacement with an actual client project. Demonstrates structured logo grid construction, clear typographic scales, and cohesive stationery specifications across print and digital assets.',
      clientLabel: 'Placeholder · Replace with Client Name',
      yearLabel: 'Sample Entry',
      deliverables: 'Logo Suite · Brand Guidelines · Business Cards · Letterhead',
      imageUrl: '/src/assets/images/work_brand_system_1795686586530.jpg',
    },
    {
      id: 'proj-social-campaign',
      title: 'Corporate Social Media Campaign Grid System',
      category: 'Social Media Campaign Design',
      shortDescription:
        'Cohesive multi-format social visual language engineered for brand consistency and high readability.',
      fullBrief:
        'Sample portfolio entry demonstrating modular social campaign grids, consistent color discipline, and reusable content calendar templates built for institutional and corporate communication teams.',
      clientLabel: 'Placeholder · Replace with Client Name',
      yearLabel: 'Sample Entry',
      deliverables: 'Campaign Visual System · Carousel Templates · Grid Guidelines',
      imageUrl: '/src/assets/images/work_social_campaign_1795687790749.jpg',
    },
    {
      id: 'proj-brochure-print',
      title: 'Institutional Annual Report & Print Publication',
      category: 'Brochure & Print Design',
      shortDescription:
        'Swiss-grid multi-page publication balancing dense corporate data tables with calm white space.',
      fullBrief:
        'Sample portfolio entry highlighting editorial book design, structured column grids, clean financial charts, and pre-press layout accuracy for corporate annual reports and institutional brochures.',
      clientLabel: 'Placeholder · Replace with Client Name',
      yearLabel: 'Sample Entry',
      deliverables: 'Multi-Page Layout · Editorial Charts · Print-Ready Files',
      imageUrl: '/src/assets/images/work_editorial_report_1795686586516.jpg',
    },
    {
      id: 'proj-infographics-viz',
      title: 'Public Administration & Workflow Infographics',
      category: 'Infographics & Data Visualization',
      shortDescription:
        'Visual hierarchy systems transforming complex civic workflows and fiscal indicators into clear diagrams.',
      fullBrief:
        'Sample portfolio entry bridging graphic communication with public policy and banking concepts—converting multi-step processes and statistical comparisons into scannable visual posters.',
      clientLabel: 'Placeholder · Replace with Client Name',
      yearLabel: 'Sample Entry',
      deliverables: 'Process Flowcharts · Statistical Posters · Visual Briefs',
      imageUrl: '/src/assets/images/work_civic_infographic_1795686587301.jpg',
    },
  ],
  services: [
    {
      id: 'srv-brand-identity',
      title: 'Brand Identity & Logo Systems',
      category: 'Identity Design',
      description:
        'Cohesive logos, brand guideline manuals, color palettes, and corporate stationery tailored for organizations seeking institutional trust.',
      deliverables: 'Logo Mark · Brand Book · Business Stationery',
      timelineNote: 'Editable Timeline / Scope',
    },
    {
      id: 'srv-print-editorial',
      title: 'Corporate Print & Annual Reports',
      category: 'Editorial & Print',
      description:
        'Structured multi-page brochures, annual reports, policy briefs, and print-ready layouts built on disciplined Swiss typographic grids.',
      deliverables: 'Brochures · Reports · Print-Ready PDFs',
      timelineNote: 'Editable Timeline / Scope',
    },
    {
      id: 'srv-social-campaigns',
      title: 'Social Media & Campaign Visuals',
      category: 'Digital Communication',
      description:
        'Consistent multi-platform campaign templates, educational carousels, and clean promotional graphics designed for clear audience recall.',
      deliverables: 'Campaign Kit · Editable Templates · Ad Visuals',
      timelineNote: 'Editable Timeline / Scope',
    },
    {
      id: 'srv-infographics',
      title: 'Infographics & Educational Visuals',
      category: 'Information Design',
      description:
        'Turning complex banking concepts, civic processes, and statistical datasets into accessible diagrams and presentation graphics.',
      deliverables: 'Data Charts · Process Diagrams · Study Visuals',
      timelineNote: 'Editable Timeline / Scope',
    },
  ],
  about: {
    introduction:
      'I am Rishi Ram Thapa, a creative Graphic Designer and dedicated learner. My interests extend beyond visual communication into management, banking, economics, research and continuous personal development.',
    educationPlaceholder:
      'Add your academic degree, university or board, and graduation year via the Site Customizer (kept blank until verified details are provided).',
    skillsSummary:
      'Brand identity systems, editorial layout, visual storytelling, social campaign architecture, data visualization, and foundational office productivity tools.',
    interestsSummary:
      'Management systems, Nepalese banking & financial literacy, macroeconomic policy, Loksewa public service preparation, and structured analytical writing.',
    careerGoalsPlaceholder:
      'Combining visual communication expertise with disciplined preparation for banking and public service examinations while building educational resources.',
  },
  learningTracks: [
    {
      id: 'track-management',
      title: 'Management & Leadership',
      shortDescription:
        'Exploring organizational behavior, strategic planning, human resource coordination, and operational decision frameworks.',
      focusAreas: [
        'Principles of Management & Organizational Structure',
        'Strategic Planning, Motivation & Leadership Styles',
        'Office Management, Filing Systems & Decision Making',
        'Corporate Ethics & Institutional Accountability',
      ],
      studyNotes:
        'Studying how clear organizational communication and structured workflows reduce friction inside both private enterprises and public institutions.',
    },
    {
      id: 'track-banking',
      title: 'Banking & Financial Sector',
      shortDescription:
        'Studying central banking functions, commercial bank operations, credit risk fundamentals, and financial inclusion.',
      focusAreas: [
        'Nepal Rastra Bank Policies & Monetary Instruments',
        'Commercial Banking Products, Deposits & Credit Appraisal',
        'Accounting Principles, Balance Sheets & Financial Ratios',
        'Digital Banking, Payment Systems & Regulatory Compliance',
      ],
      studyNotes:
        'Building practical notes on monetary policy tools, banking legislation, and structured exam preparation for banking sector examinations.',
    },
    {
      id: 'track-economics',
      title: 'Economics & Public Policy',
      shortDescription:
        'Examining macroeconomic indicators, fiscal budgets, development planning, and public resource allocation.',
      focusAreas: [
        'Microeconomic Foundations & Market Equilibrium',
        'Fiscal Policy, National Budget & Public Debt Structure',
        'Inflation, Trade Balance & Remittance Dynamics',
        'Periodic Development Plans & Sustainable Growth',
      ],
      studyNotes:
        'Translating macroeconomic surveys and budget breakdowns into clear visual summaries for rapid comprehension and analytical writing.',
    },
    {
      id: 'track-loksewa',
      title: 'Loksewa Preparation & Research',
      shortDescription:
        'Dedicated preparation across constitutional governance, administrative law, general knowledge, and analytical reasoning.',
      focusAreas: [
        'Constitution of Nepal & Federal Governance Architecture',
        'Public Administration, Civil Service & Citizen Charters',
        'General Knowledge, Current Affairs & Spatial/Quantitative IQ',
        'Structured Subjective Answer Writing & Citation Discipline',
      ],
      studyNotes:
        'Applying visual diagramming and Swiss-grid note organization to master constitutional articles, governance frameworks, and timed objective sets.',
    },
  ],
  initiative: {
    name: 'Banking Tayari Nepal',
    description:
      'An educational initiative focused on banking examinations, Loksewa preparation, financial knowledge and professional learning resources.',
    platformUrl: '',
    imageUrl: '/src/assets/images/initiative_banking_tayari_1795687791531.jpg',
    pillars: [
      {
        title: 'Learning Resources',
        detail:
          'Curated topic guides covering banking regulations, accounting concepts, and foundational public administration notes.',
      },
      {
        title: 'Exam Preparation Structure',
        detail:
          'Syllabus-aligned revision checklists, visual memory aids, and answer-structuring frameworks for banking and Loksewa aspirants.',
      },
      {
        title: 'Financial & Civic Literacy',
        detail:
          'Clear visual explainers breaking down monetary policy terms, fiscal concepts, and practical financial awareness.',
      },
    ],
  },
  articles: [
    {
      id: 'art-design-clarity',
      title: 'Why Swiss Editorial Grids Improve Complex Institutional Communication',
      category: 'Graphic Design',
      excerpt:
        'How disciplined typography, structured whitespace, and restrained color hierarchies help corporate and public documents earn reader trust.',
      publishedDate: 'Editable Draft',
      readTime: '4 min read',
      imageUrl: '/src/assets/images/work_editorial_report_1795686586516.jpg',
      content: [
        'Good graphic design is rarely about decoration. In corporate reports, banking brochures, and public-sector guidelines, clarity is the primary functional requirement.',
        'Swiss editorial design relies on mathematical column grids, deliberate whitespace, and clear typographic hierarchy so readers can scan dense policies or financial tables without fatigue.',
        'Replace this editable article draft anytime from the Site Customizer to publish your own essays, case reflections, and design breakdowns.',
      ],
    },
    {
      id: 'art-banking-foundation',
      title: 'Structuring Study Notes for Banking & Financial Sector Examinations',
      category: 'Banking',
      excerpt:
        'A visual framework for organizing monetary policy concepts, banking terminology, and numerical practice into repeatable daily review blocks.',
      publishedDate: 'Editable Draft',
      readTime: '5 min read',
      imageUrl: '/src/assets/images/initiative_banking_tayari_1795687791531.jpg',
      content: [
        'Preparing for competitive banking examinations requires connecting theoretical economics with practical central bank directives and accounting fundamentals.',
        'By organizing concepts into side-by-side comparison matrices and concise visual flowcharts, complex regulatory relationships become much easier to recall under exam timing.',
        'Use the Site Customizer to update this draft with your actual Banking Tayari Nepal study guides and topic notes.',
      ],
    },
    {
      id: 'art-economics-policy',
      title: 'Connecting Fiscal Indicators with Everyday Public Policy Literacy',
      category: 'Economics',
      excerpt:
        'Understanding how budget priorities, inflation metrics, and capital expenditure shape institutional performance and citizen outcomes.',
      publishedDate: 'Editable Draft',
      readTime: '4 min read',
      imageUrl: '/src/assets/images/work_civic_infographic_1795686587301.jpg',
      content: [
        'Economic data often remains inaccessible to general readers when presented only as raw multi-page spreadsheets.',
        'Combining economic literacy with information design enables clearer summaries of national budgets, trade balances, and development targets.',
        'This article slot is fully editable—customize the title, category, publication date, and full manuscript directly in the browser.',
      ],
    },
    {
      id: 'art-management-discipline',
      title: 'Visual Systems Meets Management Discipline in Personal Growth',
      category: 'Management',
      excerpt:
        'Applying planning, organizing, and continuous feedback loops from management theory to creative design workflows and exam preparation.',
      publishedDate: 'Editable Draft',
      readTime: '3 min read',
      imageUrl: '/src/assets/images/work_brand_system_1795686586530.jpg',
      content: [
        'Balancing creative client work with serious academic preparation depends on predictable daily systems rather than occasional bursts of motivation.',
        'Core management principles—clear objective setting, time-boxed execution, and weekly review—support both reliable design delivery and steady Loksewa progress.',
        'Click Customize Site to add new Management or Research & Learning perspectives whenever you publish.',
      ],
    },
  ],
  skills: [
    { id: 'ps', code: 'Ps', name: 'Adobe Photoshop', focus: 'Retouching & Visual Composites' },
    { id: 'ai', code: 'Ai', name: 'Adobe Illustrator', focus: 'Vector Identity & Infographics' },
    { id: 'pr', code: 'Pr', name: 'Adobe Premiere Pro', focus: 'Editorial Video Editing' },
    { id: 'ae', code: 'Ae', name: 'Adobe After Effects', focus: 'Motion Graphics & Titles' },
    { id: 'fg', code: 'Fg', name: 'Figma', focus: 'UI Systems & Wireframing' },
    { id: 'cv', code: 'Cv', name: 'Canva', focus: 'Rapid Campaign Templates' },
    { id: 'cd', code: 'Cd', name: 'CorelDRAW', focus: 'Print Layout & Signage' },
    { id: 'ms', code: 'Ms', name: 'Microsoft Office', focus: 'Reports, Data & Presentations' },
  ],
  customPages: [],
  uploadedFiles: [],
  socials: {
    behance: '',
    youtube: '',
    linkedin: '',
    github: '',
    email: '',
  },
};
