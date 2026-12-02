export type ProjectCategory =
  | 'Brand Identity & Logo Design'
  | 'Social Media Campaign Design'
  | 'Brochure & Print Design'
  | 'Infographics & Data Visualization'
  | 'Graphic Design'
  | 'Logo and Branding'
  | 'Social Media Design'
  | 'Advertising Design'
  | 'Print Design'
  | 'Data Visualization'
  | 'Video Editing'
  | 'Digital Content Creation';

export type ArticleCategory =
  | 'Banking'
  | 'Economics'
  | 'Management'
  | 'Graphic Design'
  | 'Research & Learning';

export type DisplayFontOption =
  | 'Manrope'
  | 'Plus Jakarta Sans'
  | 'Outfit'
  | 'Bricolage Grotesque'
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

export type ImageRatioOption = '4:3' | '6:7' | '1:1' | '16:9';

export const IMAGE_RATIO_VALUES: Record<ImageRatioOption, number> = {
  '6:7': 6 / 7,
  '1:1': 1,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
};

export interface PortfolioProject {
  id: string;
  slug?: string;
  title: string;
  category: ProjectCategory;
  shortDescription: string;
  fullBrief: string;
  clientLabel: string;
  yearLabel: string;
  deliverables: string;
  tools?: string[];
  imageUrl: string;
  galleryImages?: string[];
  thumbnailMode?: 'single' | 'collage';
  thumbnailRatio?: ImageRatioOption;
  externalUrl?: string;
  featured?: boolean;
  sortOrder?: number;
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
  personalJourney?: string;
  experienceSummary?: string;
  designExpertise?: string;
  financeFocus?: string;
  loksewaJourney?: string;
  visionGoals?: string;
}

export interface SocialLinks {
  behance: string;
  youtube: string;
  linkedin: string;
  github: string;
  email: string;
  location?: string;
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
  { label: 'Manrope', value: 'Manrope', style: 'Precision Editorial Sans' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans', style: 'Modern Corporate Sans' },
  { label: 'Outfit', value: 'Outfit', style: 'Clean Geometric Display' },
  { label: 'Bricolage Grotesque', value: 'Bricolage Grotesque', style: 'Expressive Neo-Grotesque' },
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
    name: 'Executive Navy & Royal Blue',
    primaryColor: '#101C32',
    accentColor: '#2864D8',
    softSurfaceColor: '#F8F9FC',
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

export const BEHANCE_RISHI_PROJECTS: PortfolioProject[] = [
  {
    id: 'behance-251849409',
    title: 'Asar 15 — Dhan Diwas',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Festive visual poster and social campaign graphic celebrating National Paddy Day (Asar 15 / Dhan Diwas).',
    fullBrief:
      'Published on Behance as part of Rishi Ram Thapa’s seasonal cultural visual series, combining traditional Nepalese agricultural motifs with balanced modern typography.',
    clientLabel: 'Personal / Cultural Series',
    yearLabel: 'Jun 2026',
    deliverables: 'Social Poster · Campaign Visual',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/b48d63251849409.Y3JvcCwxODAwLDE0MDcsMCwyODk.jpg',
    externalUrl: 'https://www.behance.net/gallery/251849409/Asar-15-Dhan-Diwas',
  },
  {
    id: 'behance-248572633',
    title: 'Happy New Year 2083',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Nepali New Year 2083 greeting artwork crafted for digital and social media brand communication.',
    fullBrief:
      'Festive greeting visual for Bikram Sambat 2083 designed with clean compositional hierarchy, cultural warmth, and high social readability.',
    clientLabel: 'Festival Campaign',
    yearLabel: 'May 2026',
    deliverables: 'Greeting Graphic · Social Media Post',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/404/b4c157248572633.Y3JvcCwxODAxLDE0MDgsMCwxODI.jpg',
    externalUrl: 'https://www.behance.net/gallery/248572633/Happy-new-year-2083',
  },
  {
    id: 'behance-248572273',
    title: 'Loktantra Diwas 2083',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Civic commemorative graphic celebrating Democracy Day (Loktantra Diwas 2083) in Nepal.',
    fullBrief:
      'Editorial and civic social visual honoring Loktantra Diwas 2083 with patriotic color restraint, structured typography, and institutional clarity.',
    clientLabel: 'Civic & National Day Series',
    yearLabel: 'May 2026',
    deliverables: 'Commemorative Poster · Digital Visual',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/d5442b248572273.Y3JvcCwxNDEwLDExMDMsMTk1LDM1Ng.jpg',
    externalUrl: 'https://www.behance.net/gallery/248572273/Laoktantra-Diwas-2083',
  },
  {
    id: 'behance-248572167',
    title: 'International Labour Day',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Commemorative social campaign design honoring workforce contribution on International Labour Day.',
    fullBrief:
      'Clean institutional campaign design created for May 1 International Labour Day, pairing bold visual iconography with clear typographic balance.',
    clientLabel: 'Civic & Global Day Series',
    yearLabel: 'May 2026',
    deliverables: 'Campaign Artwork · Social Graphic',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/374de8248572167.Y3JvcCwxODk2LDE0ODMsMCwzMDU.jpg',
    externalUrl: 'https://www.behance.net/gallery/248572167/International-Labour-Day',
  },
  {
    id: 'behance-247276637',
    title: 'Ram Nawami Greeting Design',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Devotional festival visual and social post artwork celebrating Ram Nawami.',
    fullBrief:
      'Cultural greeting composition featuring refined color harmony and typographic framing for Ram Nawami social broadcasts.',
    clientLabel: 'Cultural Festival Series',
    yearLabel: 'Apr 2026',
    deliverables: 'Festival Poster · Digital Card',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/0646e9247276637.Y3JvcCwxNzY1LDEzODEsNjEsMjM1.jpg',
    externalUrl: 'https://www.behance.net/gallery/247276637/Ramnawani',
  },
  {
    id: 'behance-247276429',
    title: 'Oxford Education Consultancy Reels',
    category: 'Brand Identity & Logo Design',
    shortDescription:
      'Branded consultancy reels cover and promotional social visual system for Oxford Education.',
    fullBrief:
      'Client social branding and reels layout designed for Oxford Education Consultancy, engineered for quick scannability and consistent brand recognition.',
    clientLabel: 'Oxford Education Consultancy',
    yearLabel: 'Apr 2026',
    deliverables: 'Reels Cover · Social Brand Visual',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/ac4a8a247276429.Y3JvcCw5ODIsNzY4LDQ4LDE4NA.jpg',
    externalUrl: 'https://www.behance.net/gallery/247276429/Consultancy-reels-oxford-education',
  },
  {
    id: 'behance-243189713',
    title: 'Sahid Diwas (Martyrs’ Day)',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Tribute poster design honoring Nepal’s martyrs on Sahid Diwas.',
    fullBrief:
      'Respectful, minimal commemorative artwork created for Sahid Diwas using disciplined composition and sober editorial typography.',
    clientLabel: 'Civic & National Day Series',
    yearLabel: 'Jan 2026',
    deliverables: 'Tribute Poster · Social Graphic',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/2373ce243189713.Y3JvcCwxMTk2LDkzNiwzOCwzMg.jpg',
    externalUrl: 'https://www.behance.net/gallery/243189713/Sahid-Diwas',
  },
  {
    id: 'behance-242745523',
    title: 'Happy Saraswati Puja',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Festival greeting artwork celebrating Basanta Panchami & Saraswati Puja.',
    fullBrief:
      'Educational and cultural visual tribute for Saraswati Puja celebrating knowledge, learning, and artistic craft.',
    clientLabel: 'Cultural Festival Series',
    yearLabel: 'Jan 2026',
    deliverables: 'Greeting Design · Social Post',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/583ef4242745523.Y3JvcCwxNjY3LDEzMDQsMjAsOA.jpg',
    externalUrl: 'https://www.behance.net/gallery/242745523/Happy-Sarasoti-puja-Sarasoti-puja-ko-suvakman',
  },
  {
    id: 'behance-241371841',
    title: 'Tamu Lhosar Design',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Cultural celebration poster crafted for Tamu Lhosar greetings.',
    fullBrief:
      'Vibrant yet structured festive greeting layout created for Tamu Lhosar digital communication.',
    clientLabel: 'Cultural Festival Series',
    yearLabel: 'Jan 2026',
    deliverables: 'Festival Poster · Campaign Visual',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/400d17241371841.Y3JvcCwxNjIxLDEyNjcsNjAsMjg.jpg',
    externalUrl: 'https://www.behance.net/gallery/241371841/Tamu-lhosar-Design',
  },
  {
    id: 'behance-241371687',
    title: 'Happy New Year 2026 Design',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Clean celebratory typographic graphic for New Year 2026 greetings.',
    fullBrief:
      'Modern New Year social campaign composition emphasizing clean typography and bold focal hierarchy.',
    clientLabel: 'Seasonal Campaign',
    yearLabel: 'Jan 2026',
    deliverables: 'Greeting Card · Social Visual',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/0cff74241371687.Y3JvcCwxNzIzLDEzNDgsMCww.jpg',
    externalUrl: 'https://www.behance.net/gallery/241371687/Happy-new-year-Design',
  },
  {
    id: 'behance-239878507',
    title: 'Dhanya Purnima, Yomari Punhi & Udhauli',
    category: 'Social Media Campaign Design',
    shortDescription:
      'Multi-cultural harvest festival greeting celebrating Dhanya Purnima, Yomari Punhi, and Udhauli Parba.',
    fullBrief:
      'Inclusive cultural visual bringing together Dhanya Purnima, Yomari Punhi, and Udhauli Parba celebrations into a cohesive editorial layout.',
    clientLabel: 'Cultural Festival Series',
    yearLabel: 'Dec 2025',
    deliverables: 'Festival Poster · Digital Artwork',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/24b80b239878507.Y3JvcCwxNzIwLDEzNDYsNCww.jpg',
    externalUrl: 'https://www.behance.net/gallery/239878507/Dhanya-purnima-Yomori-Punhi-Udhauli-Parba-Greeting',
  },
  {
    id: 'behance-236846279',
    title: 'Tihar Greeting Design — Subha Dipawali',
    category: 'Social Media Campaign Design',
    shortDescription:
      'All-in-one Tihar & Subha Dipawali festive campaign visual showcase.',
    fullBrief:
      'Warm celebratory greeting visual designed for Tihar and Dipawali social campaigns, showcasing festive lighting aesthetics and crisp headline layout.',
    clientLabel: 'Cultural Festival Series',
    yearLabel: 'Oct 2025',
    deliverables: 'Festival Suite · Campaign Graphic',
    imageUrl: 'https://mir-s3-cdn-cf.behance.net/projects/808/7b83de236846279.Y3JvcCwxODY0LDE0NTgsNjksMzI3.jpg',
    externalUrl: 'https://www.behance.net/gallery/236846279/Tihar-Greeting-Design-all-in-one-Suva-Dipawali',
  },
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
  tagline: 'Creativity. Knowledge. Growth.',
  heroBadge: 'Creativity. Knowledge. Growth.',
  heroIntro:
    "I'm Rishi Ram Thapa — a Graphic Designer and Finance Learner with a passion for creativity, knowledge, banking and public service.",
  brandStatement:
    "I'm Rishi Ram Thapa — a Graphic Designer, Finance Learner, and Loksewa Aspirant dedicated to purposeful visual craft, banking literacy, and continuous research.",
  footerTagline: 'Designing Ideas. Learning Every Day.',
  portraitDataUrl: null,
  cvFileName: null,
  cvDataUrl: null,
  theme: {
    primaryColor: '#101C32',
    accentColor: '#2864D8',
    softSurfaceColor: '#F8F9FC',
    displayFont: 'Manrope',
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
  projects: BEHANCE_RISHI_PROJECTS,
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
      'I am Rishi Ram Thapa, a Graphic Designer, Finance Learner, and Loksewa Aspirant committed to pairing visual clarity with disciplined analytical study across banking, economics, and public administration.',
    educationPlaceholder:
      'Update academic credentials, university/board, and completion year directly from Admin Dashboard -> Site Settings (left factual without fabricated entries).',
    skillsSummary:
      'Brand identity systems, social media campaign design, print layout, data visualization, and clear visual communication using Adobe Creative Cloud, Figma, and Canva.',
    interestsSummary:
      'Nepal Rastra Bank monetary policy, commercial banking systems, fiscal policy, constitutional governance, and structured public service preparation.',
    careerGoalsPlaceholder:
      'Combining visual communication expertise with disciplined preparation for banking and public service examinations while building practical study resources.',
    personalJourney:
      'My work sits at the intersection of creative communication and public-sector & financial learning—believing that clear visuals and structured notes help ideas travel farther.',
    experienceSummary:
      'Hands-on freelance and digital creative design across branding, social campaigns, consultancy visuals, and seasonal cultural design suites published on Behance.',
    designExpertise:
      'Focusing on Swiss typographic hierarchy, institutional color restraint, brand consistency, print-ready brochures, and scannable data communication.',
    financeFocus:
      'Dedicated self-study and structured note-making around Nepal Rastra Bank directives, BAFIA 2073, fiscal indicators, and macroeconomic literacy.',
    loksewaJourney:
      'Systematic preparation across Public Administration, Constitution of Nepal, Governance, Management, and 5-mark / 10-mark analytical answer writing.',
    visionGoals:
      'To build enduring creative work, contribute meaningfully through banking or public service, and share well-organized, verifiable knowledge resources.',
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
    behance: 'https://www.behance.net/rishiramthapa',
    youtube: '',
    linkedin: '',
    github: '',
    email: '',
  },
};
