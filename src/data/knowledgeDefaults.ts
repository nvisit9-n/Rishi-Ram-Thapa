export interface ReferenceLink {
  label: string;
  url: string;
}

export type ArticleSectionType = 'blog' | 'knowledge';
export type PublicationStatus = 'draft' | 'published' | 'scheduled';
export type SimpleStatus = 'draft' | 'published';

export interface CmsArticle {
  id: string;
  slug: string;
  section: ArticleSectionType;
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  featuredImage: string;
  excerpt: string;
  body: string;
  references: ReferenceLink[];
  authorName: string;
  publishedDate: string;
  updatedDateLabel: string;
  readTime: string;
  status: PublicationStatus;
  publishAt: string;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
}

export type LoksewaNoteType =
  | 'note'
  | 'model_answer_5'
  | 'model_answer_10'
  | 'practice_question';

export interface LoksewaNote {
  id: string;
  slug: string;
  subject: string;
  topic: string;
  noteType: LoksewaNoteType;
  title: string;
  questionPrompt: string;
  summary: string;
  content: string;
  keyTakeaways: string[];
  references: ReferenceLink[];
  publishedDate: string;
  updatedDateLabel: string;
  status: SimpleStatus;
}

export type NrbClassification = 'educational_note' | 'official_reference';

export interface NrbNote {
  id: string;
  slug: string;
  category: string;
  title: string;
  summary: string;
  content: string;
  contentClassification: NrbClassification;
  officialSources: ReferenceLink[];
  publishedDate: string;
  updatedDateLabel: string;
  status: SimpleStatus;
}

export type ResourceCategory =
  | 'Study Notes'
  | 'PDF Documents'
  | 'Model Answers'
  | 'Reference Materials';

export interface StudyResource {
  id: string;
  title: string;
  description: string;
  category: ResourceCategory;
  subjectArea: string;
  fileName: string;
  sizeLabel: string;
  mediaRef: string;
  uploadedAt: string;
  status: SimpleStatus;
}

export type McqDifficulty = 'basic' | 'intermediate' | 'exam_level';

export interface McqQuestion {
  id: string;
  topic: string;
  difficulty: McqDifficulty;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  referenceLabel: string;
  status: SimpleStatus;
}

export interface ContactInquiry {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  inquiryType: string;
  message: string;
  isRead: boolean;
  createdAtLabel?: string;
}

export const PORTFOLIO_PUBLIC_CATEGORIES = [
  'All',
  'Graphic Design',
  'Logo and Branding',
  'Social Media Design',
  'Advertising Design',
  'Print Design',
  'Data Visualization',
  'Video Editing',
  'Digital Content Creation',
  'Brand Identity & Logo Design',
  'Social Media Campaign Design',
  'Brochure & Print Design',
  'Infographics & Data Visualization',
] as const;

export const LOKSEWA_SUBJECTS = [
  'Management',
  'Public Administration',
  'Constitution of Nepal',
  'Governance',
  'Public Policy',
  'Development and Planning',
  'Financial Management',
  'Banking and Economics',
  'Current Affairs',
  'Answer Writing Practice',
] as const;

export const NRB_CATEGORIES = [
  'Nepal Rastra Bank',
  'Monetary Policy',
  'Banking System',
  'Financial Institutions',
  'Financial Regulations',
  'Financial Inclusion',
  'Financial Literacy',
  'Capital Market',
  'Banking Indicators',
  'Economic Analysis',
] as const;

export const KNOWLEDGE_TOPICS = [
  'Nepalese Economy',
  'National Budget',
  'Economic Survey',
  'Monetary Policy',
  'Fiscal Policy',
  'International Economy',
  'Financial Markets',
  'National Current Affairs',
  'International Current Affairs',
  'Research and Analysis',
] as const;

export const BLOG_CATEGORIES = [
  'Banking',
  'Economics',
  'Management',
  'Graphic Design',
  'Research & Learning',
  'Public Policy',
] as const;

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  'Study Notes',
  'PDF Documents',
  'Model Answers',
  'Reference Materials',
];

export const MCQ_TOPICS = [
  'Loksewa Governance & Constitution',
  'NRB & Monetary Policy',
  'Banking & Financial Institutions',
  'Management & Administration',
  'Nepalese Economy & Budget',
] as const;

export function slugifyText(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `entry-${Date.now().toString(36)}`;
}

export function estimateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.ceil(words / 200));
  return `${mins} min read`;
}

export const DEFAULT_CMS_ARTICLES: CmsArticle[] = [
  {
    id: 'art-swiss-editorial-clarity',
    slug: 'why-swiss-editorial-grids-improve-institutional-communication',
    section: 'blog',
    title: 'Why Swiss Editorial Grids Improve Complex Institutional Communication',
    subtitle: 'Applying mathematical visual hierarchy to annual reports, policy briefs, and public documents.',
    category: 'Graphic Design',
    tags: ['Editorial Design', 'Visual Hierarchy', 'Branding'],
    featuredImage: '/src/assets/images/work_editorial_report_1795686586516.jpg',
    excerpt:
      'How disciplined typography, structured whitespace, and restrained color hierarchies help corporate and public documents earn reader trust.',
    body: [
      'Good graphic design is rarely about surface decoration. In corporate annual reports, financial statements, and public-sector guidelines, structural clarity is the primary functional requirement.',
      '## The Role of Grid Systems',
      'Swiss editorial typography relies on repeatable column proportions, generous margins, and clear contrast between headings, body prose, and numerical tables. When numbers align cleanly and hierarchy stays predictable, readers navigate dense policies with far less friction.',
      '## Visual Restraint Builds Credibility',
      'Overusing gradients, ornamental badges, or competing accent colors weakens institutional trust. Limiting the palette to a primary navy anchor, one functional accent blue, and calm neutral surfaces keeps focus strictly on the message.',
      '## Bridging Design & Knowledge Publishing',
      'Whether designing a civic poster or organizing study notes for banking and Loksewa preparation, the same discipline applies: structure complex facts into clear visual blocks so readers retain what matters.',
    ].join('\n\n'),
    references: [
      { label: 'Behance Portfolio Works', url: 'https://www.behance.net/rishiramthapa' },
    ],
    authorName: 'Rishi Ram Thapa',
    publishedDate: '2026-05-12',
    updatedDateLabel: '2026-05-18',
    readTime: '4 min read',
    status: 'published',
    publishAt: '',
    featured: true,
    seoTitle: 'Swiss Editorial Grids in Institutional Design | Rishi Ram Thapa',
    seoDescription:
      'How typographic hierarchy and clean grid systems strengthen corporate and public-sector communication.',
  },
  {
    id: 'art-nrb-monetary-instruments',
    slug: 'monetary-policy-instruments-nepal-rastra-bank-overview',
    section: 'knowledge',
    title: 'Understanding Monetary Policy Instruments in Nepal Rastra Bank’s Framework',
    subtitle: 'A structured learner guide to liquidity management tools, CRR, SLR, Bank Rate, and Interest Rate Corridor.',
    category: 'Nepalese Economy',
    tags: ['Monetary Policy', 'NRB', 'Banking Exam'],
    featuredImage: '/src/assets/images/initiative_banking_tayari_1795687791531.jpg',
    excerpt:
      'Breaking down direct and indirect monetary policy tools used by Nepal Rastra Bank to maintain price stability and external sector balance.',
    body: [
      'Central banking questions in both NRB Officer/Assistant exams and Loksewa financial papers test how effectively monetary instruments influence banking liquidity and credit growth.',
      '## Quantitative & Liquidity Tools',
      '- Cash Reserve Ratio (CRR): The minimum share of total deposit liabilities commercial banks must maintain with Nepal Rastra Bank.\n- Statutory Liquidity Ratio (SLR): Liquid assets (including government securities and vault cash) held as a statutory safeguard.\n- Bank Rate & Policy Rate: Benchmark rates signaling the central bank’s stance and anchoring the Interest Rate Corridor (IRC).',
      '## Interest Rate Corridor Mechanics',
      'The Interest Rate Corridor binds short-term interbank rates between the Standing Liquidity Facility (SLF) ceiling and the Standing Deposit Facility (SDF) floor, helping reduce volatility in money market rates.',
      '## Exam Synthesis Tip',
      'Always connect quantitative instruments with three outcomes: excess liquidity absorption, credit expansion control, and external reserve protection. Verify exact annual rate revisions against official NRB circulars before sitting exams.',
    ].join('\n\n'),
    references: [
      { label: 'Nepal Rastra Bank Official Portal', url: 'https://www.nrb.org.np/' },
    ],
    authorName: 'Rishi Ram Thapa',
    publishedDate: '2026-06-01',
    updatedDateLabel: '2026-06-04',
    readTime: '5 min read',
    status: 'published',
    publishAt: '',
    featured: true,
    seoTitle: 'NRB Monetary Policy Instruments Study Guide | Rishi Ram Thapa',
    seoDescription:
      'Structured study notes on Nepal Rastra Bank CRR, SLR, Bank Rate, and Interest Rate Corridor mechanics.',
  },
  {
    id: 'art-fiscal-budget-literacy',
    slug: 'connecting-fiscal-indicators-with-public-policy-literacy',
    section: 'knowledge',
    title: 'Connecting Fiscal Indicators with Everyday Public Policy Literacy',
    subtitle: 'Reading Nepal’s national budget priorities, recurrent vs. capital expenditure, and public debt sustainability.',
    category: 'National Budget',
    tags: ['Fiscal Policy', 'National Budget', 'Public Policy'],
    featuredImage: '/src/assets/images/work_civic_infographic_1795686587301.jpg',
    excerpt:
      'Understanding how revenue mobilization, capital execution, and fiscal deficit financing shape institutional outcomes.',
    body: [
      'Economic survey reports and annual budget speeches often feel dense when read as standalone statistical annexes. Yet every fiscal line translates directly into infrastructure delivery, service efficiency, and macroeconomic stability.',
      '## Recurrent vs. Capital Expenditure',
      'Distinguishing routine administrative obligations (recurrent spending) from productive asset creation (capital expenditure) helps analysts evaluate long-term growth capacity.',
      '## Revenue & Deficit Financing',
      'Tracking tax-to-GDP mobilization alongside domestic borrowing vs. concessional foreign aid reveals how fiscal space supports federal and provincial development priorities.',
    ].join('\n\n'),
    references: [
      { label: 'Ministry of Finance Nepal', url: 'https://mof.gov.np/' },
    ],
    authorName: 'Rishi Ram Thapa',
    publishedDate: '2026-05-24',
    updatedDateLabel: '2026-05-24',
    readTime: '4 min read',
    status: 'published',
    publishAt: '',
    featured: false,
    seoTitle: 'Fiscal Indicators & Public Policy Literacy | Rishi Ram Thapa',
    seoDescription:
      'A clear framework for understanding recurrent expenditure, capital budgets, and fiscal sustainability in Nepal.',
  },
  {
    id: 'art-management-study-systems',
    slug: 'management-discipline-for-creative-and-exam-consistency',
    section: 'blog',
    title: 'Applying Management Discipline to Creative Workflows & Exam Preparation',
    subtitle: 'How planning cycles, time-boxing, and structured revision balance design craft with Loksewa study.',
    category: 'Management',
    tags: ['Management', 'Loksewa', 'Personal Growth'],
    featuredImage: '/src/assets/images/work_brand_system_1795686586530.jpg',
    excerpt:
      'Balancing client visual work with serious academic preparation depends on predictable daily systems rather than occasional bursts of effort.',
    body: [
      'Creative exploration and competitive examination preparation often seem like opposite routines. In practice, both rely on deliberate planning, measurable milestones, and regular feedback.',
      '## Time-Boxed Daily Blocks',
      'Separating analytical study hours (constitution, banking notes, answer writing) from creative production hours protects deep focus and reduces context-switching fatigue.',
      '## Weekly Revision Loops',
      'Reviewing completed model answers and published design deliverables every weekend turns scattered effort into compounding personal growth.',
    ].join('\n\n'),
    references: [],
    authorName: 'Rishi Ram Thapa',
    publishedDate: '2026-05-05',
    updatedDateLabel: '2026-05-05',
    readTime: '3 min read',
    status: 'published',
    publishAt: '',
    featured: true,
    seoTitle: 'Management Discipline for Design & Exam Prep | Rishi Ram Thapa',
    seoDescription:
      'Combining planning frameworks with visual production and disciplined Loksewa study routines.',
  },
];

export const DEFAULT_LOKSEWA_NOTES: LoksewaNote[] = [
  {
    id: 'lok-good-governance-10m',
    slug: 'challenges-and-reforms-for-good-governance-in-nepal',
    subject: 'Governance',
    topic: 'Good Governance & Administrative Accountability',
    noteType: 'model_answer_10',
    title: 'Challenges and Practical Reforms for Strengthening Good Governance in Nepal',
    questionPrompt:
      'Define good governance and critically analyze the major challenges and reform measures for strengthening good governance in Nepal’s public administration. (10 Marks)',
    summary:
      'Structured 10-mark analytical model answer linking constitutional principles, Good Governance Act 2064, institutional challenges, and citizen-centric reforms.',
    content: [
      '### 1. Introduction (2 Marks)',
      'Good governance refers to the transparent, accountable, participatory, equitable, and rule-of-law-based exercise of public authority to deliver effective citizen services. In Nepal, the Constitution of Nepal (2072) and the Good Governance (Management and Operation) Act, 2064 establish accountability, transparency, and citizen charters as statutory duties across federal, provincial, and local tiers.',
      '### 2. Core Challenges in Nepal (4 Marks)',
      '- Procedural Complexity & Service Delays: Multi-layer file approvals and fragmented coordination slow routine service delivery.\n- Inter-Governmental Capacity Gaps: Varying fiscal, technical, and human resource capacity across 753 local levels and provinces.\n- Integrity & Accountability Deficits: Weak follow-through on audit observations, social audits, and grievance redressal mechanisms.\n- Slow Digital Interoperability: Siloed information systems limiting end-to-end e-governance.',
      '### 3. Reform Measures & Way Forward (3 Marks)',
      '- Enforce citizen charter compliance with measurable service-delivery timelines and digital tracking.\n- Strengthen result-based performance evaluation across civil service leadership.\n- Institutionalize open budget portals, social audits, and proactive right-to-information disclosures.\n- Expand integrated e-governance and digital payment infrastructure.',
      '### 4. Conclusion (1 Mark)',
      'Transforming administrative culture from process-oriented control to citizen-centered service delivery is essential to realize Nepal’s constitutional promise of good governance.',
    ].join('\n\n'),
    keyTakeaways: [
      'Cite Constitution of Nepal (2072) & Good Governance Act, 2064 accurately.',
      'Balance challenges with actionable administrative, digital, and accountability reforms.',
      'Keep headings numbered and proportionate to 10-mark weightage.',
    ],
    references: [
      { label: 'Nepal Law Commission', url: 'https://lawcommission.gov.np/' },
    ],
    publishedDate: '2026-06-02',
    updatedDateLabel: '2026-06-02',
    status: 'published',
  },
  {
    id: 'lok-fundamental-rights-5m',
    slug: 'fundamental-rights-and-constitutional-remedies-summary',
    subject: 'Constitution of Nepal',
    topic: 'Part 3: Fundamental Rights (Articles 16–48)',
    noteType: 'model_answer_5',
    title: 'Key Features of Fundamental Rights in the Constitution of Nepal',
    questionPrompt:
      'Highlight the distinct characteristics of Fundamental Rights guaranteed under Part 3 of the Constitution of Nepal. (5 Marks)',
    summary:
      'Concise 5-mark exam answer summarizing Articles 16–48, socio-economic rights expansion, and Article 46/133/144 constitutional remedies.',
    content: [
      '### Answer Outline',
      'Part 3 (Articles 16–48) of the Constitution of Nepal guarantees 31 fundamental rights reflecting civil, political, economic, social, and cultural protections.',
      '- Comprehensive Coverage: Extends beyond classical freedoms (Articles 17–19) to right to food (Art. 36), housing (Art. 37), health (Art. 35), social security (Art. 43), and consumer rights (Art. 44).\n- Inclusion & Social Justice: Dedicated protections for women (Art. 38), children (Art. 39), Dalits (Art. 40), and senior citizens (Art. 41).\n- Enforceability: Protected through Article 46 via Supreme Court (Art. 133) and High Court (Art. 144) writ jurisdiction (Habeas Corpus, Mandamus, Certiorari, Prohibition, Quo Warranto).\n- Duty Balance: Paired with citizen duties under Article 48.',
    ].join('\n\n'),
    keyTakeaways: [
      '31 Fundamental Rights across Articles 16–46; implementation deadline Art. 47; duties Art. 48.',
      'Always mention writ jurisdiction under Articles 133 and 144.',
    ],
    references: [
      { label: 'Constitution of Nepal Official Text', url: 'https://lawcommission.gov.np/' },
    ],
    publishedDate: '2026-05-28',
    updatedDateLabel: '2026-05-28',
    status: 'published',
  },
  {
    id: 'lok-planning-office-mgmt',
    slug: 'records-management-and-filing-principles-public-administration',
    subject: 'Public Administration',
    topic: 'Office Procedures & Records Management',
    noteType: 'note',
    title: 'Scientific Records Management, Tippani Writing & Indexing Systems',
    questionPrompt: '',
    summary:
      'Core administrative study note covering classification, retention schedules, tippani structure, and institutional memory.',
    content: [
      '### Why Records Management Matters',
      'Public institutions rely on verifiable paper and digital trails for legal continuity, audit accountability, and policy consistency.',
      '### Core Filing Methods',
      '- Subject-wise Filing: Groups correspondence by thematic administrative topic.\n- Chronological & Numerical Indexing: Supports rapid audit tracing.\n- Retention & Disposal Schedules: Categorizes permanent records (A-grade), medium-term records, and routine correspondence.',
      '### Effective Tippani Structure',
      '1. Brief statement of issue or applicant request.\n2. Applicable Act, Rule, and precedent summary.\n3. Clear analytical opinion and specific recommendation for decision.',
    ].join('\n\n'),
    keyTakeaways: [
      'Good tippani stays factual, cites legal authority first, and proposes a clear decision option.',
    ],
    references: [],
    publishedDate: '2026-05-20',
    updatedDateLabel: '2026-05-20',
    status: 'published',
  },
];

export const DEFAULT_NRB_NOTES: NrbNote[] = [
  {
    id: 'nrb-central-bank-functions',
    slug: 'core-functions-and-mandate-of-nepal-rastra-bank',
    category: 'Nepal Rastra Bank',
    title: 'Statutory Objectives & Core Mandate under the Nepal Rastra Bank Act, 2058',
    summary:
      'Study breakdown of NRB’s price stability, external balance, financial system stability, and payment oversight functions.',
    content: [
      '### Educational Study Summary',
      'Established under the Nepal Rastra Bank Act, 2058 (replacing the 2012 Act), Nepal Rastra Bank serves as Nepal’s central bank with primary responsibilities in monetary formulation, currency issuance, foreign exchange reserve management, and banking supervision.',
      '### Primary Statutory Objectives',
      '- Formulate necessary monetary and foreign exchange policies to maintain price and balance of payments stability.\n- Promote stability and liquidity across banking and financial institutions.\n- Develop a secure, healthy, and efficient payment system.\n- Regulate, inspect, and supervise licensed BFIs to maintain public confidence.',
      '### Governance Note',
      'Always cross-verify amendments and annual Monetary Policy announcements directly from NRB’s official publications listed below.',
    ].join('\n\n'),
    contentClassification: 'educational_note',
    officialSources: [
      { label: 'Nepal Rastra Bank — Acts & Regulations', url: 'https://www.nrb.org.np/' },
      { label: 'NRB Monetary Policy Publications', url: 'https://www.nrb.org.np/category/monetary-policy/' },
    ],
    publishedDate: '2026-06-03',
    updatedDateLabel: '2026-06-03',
    status: 'published',
  },
  {
    id: 'nrb-bfi-classification',
    slug: 'classification-of-banks-and-financial-institutions-bafia',
    category: 'Financial Institutions',
    title: 'BAFIA Classification: Class A, B, C, D & Infrastructure Banks in Nepal',
    summary:
      'Comparative reference distinguishing licensing scopes, core services, and regulatory supervision under BAFIA 2073.',
    content: [
      '### Institutional Framework Overview',
      'Under the Bank and Financial Institution Act (BAFIA), 2073, licensed BFIs are categorized by capital base and permitted financial operations:',
      '- Class A (Commercial Banks): Full-spectrum domestic and international trade finance, large deposits, letters of credit, and corporate/retail lending.\n- Class B (Development Banks): Regional/national deposit mobilization and development/project lending within regulatory limits.\n- Class C (Finance Companies): Consumer, hire-purchase, and specialized fixed-deposit financial intermediation.\n- Class D (Microfinance Financial Institutions): Collateral-free and small enterprise financial inclusion across rural and semi-urban communities.\n- Infrastructure Development Bank: Long-term infrastructure project financing.',
      '### Disclaimer',
      'This summary is an educational study guide; exact capital thresholds and operational directives are governed exclusively by official NRB Unified Directives.',
    ].join('\n\n'),
    contentClassification: 'educational_note',
    officialSources: [
      { label: 'NRB Unified Directives & Circulars', url: 'https://www.nrb.org.np/' },
    ],
    publishedDate: '2026-05-29',
    updatedDateLabel: '2026-05-29',
    status: 'published',
  },
];

export const DEFAULT_STUDY_RESOURCES: StudyResource[] = [
  {
    id: 'res-nrb-act-checklist',
    title: 'NRB & Banking Sector Exam Revision Checklist',
    description:
      'Structured study syllabus checklist covering monetary policy tools, BAFIA 2073, CAMELS framework, and AML/CFT basics.',
    category: 'Study Notes',
    subjectArea: 'Banking and Economics',
    fileName: 'nrb-revision-checklist-guide.txt',
    sizeLabel: 'Study Guide',
    mediaRef: '',
    uploadedAt: '2026-06-01',
    status: 'published',
  },
  {
    id: 'res-loksewa-answer-template',
    title: 'Loksewa 5-Mark & 10-Mark Answer Structuring Framework',
    description:
      'Clean time-allocation and heading template for writing clear, well-cited subjective answers in public service exams.',
    category: 'Model Answers',
    subjectArea: 'Answer Writing Practice',
    fileName: 'loksewa-answer-framework.txt',
    sizeLabel: 'Template',
    mediaRef: '',
    uploadedAt: '2026-05-25',
    status: 'published',
  },
];

export const DEFAULT_MCQS: McqQuestion[] = [
  {
    id: 'mcq-1',
    topic: 'NRB & Monetary Policy',
    difficulty: 'basic',
    question: 'Under which Act is Nepal Rastra Bank currently operating as the central bank of Nepal?',
    options: [
      'Nepal Rastra Bank Act, 2012',
      'Nepal Rastra Bank Act, 2058',
      'Bank and Financial Institution Act, 2073',
      'Monetary Policy Act, 2064',
    ],
    correctIndex: 1,
    explanation:
      'While NRB was originally established in 2013 B.S. under the 2012 Act, it currently operates under the Nepal Rastra Bank Act, 2058 (2002).',
    referenceLabel: 'Nepal Rastra Bank Act, 2058',
    status: 'published',
  },
  {
    id: 'mcq-2',
    topic: 'Loksewa Governance & Constitution',
    difficulty: 'basic',
    question: 'Which Part of the Constitution of Nepal (2072) guarantees Fundamental Rights?',
    options: ['Part 2', 'Part 3', 'Part 4', 'Part 5'],
    correctIndex: 1,
    explanation:
      'Part 3 (Articles 16 to 48) of the Constitution of Nepal guarantees Fundamental Rights and outlines citizen duties under Article 48.',
    referenceLabel: 'Constitution of Nepal — Part 3',
    status: 'published',
  },
  {
    id: 'mcq-3',
    topic: 'Banking & Financial Institutions',
    difficulty: 'intermediate',
    question: 'In Nepal’s banking regulatory framework (BAFIA 2073), Microfinance Financial Institutions are licensed under which class?',
    options: ['Class A', 'Class B', 'Class C', 'Class D'],
    correctIndex: 3,
    explanation:
      'BAFIA 2073 categorizes Commercial Banks as Class A, Development Banks as Class B, Finance Companies as Class C, and Microfinance Institutions as Class D.',
    referenceLabel: 'BAFIA 2073 — Classification of BFIs',
    status: 'published',
  },
  {
    id: 'mcq-4',
    topic: 'NRB & Monetary Policy',
    difficulty: 'intermediate',
    question: 'What does the Cash Reserve Ratio (CRR) primarily regulate in commercial banking operations?',
    options: [
      'Maximum foreign equity ownership in a bank',
      'Minimum cash reserves commercial banks must hold with the central bank against deposit liabilities',
      'Annual dividend payout ratio for shareholders',
      'Fixed interest rates on long-term infrastructure bonds',
    ],
    correctIndex: 1,
    explanation:
      'CRR is a direct monetary policy instrument requiring banks to keep a prescribed percentage of their total deposit liabilities as reserve balance at Nepal Rastra Bank.',
    referenceLabel: 'NRB Monetary Policy Framework',
    status: 'published',
  },
  {
    id: 'mcq-5',
    topic: 'Management & Administration',
    difficulty: 'basic',
    question: 'In classical management functions (POSDCORB), what does the letter "D" stand for?',
    options: ['Delegation', 'Directing', 'Documentation', 'Departmentalization'],
    correctIndex: 1,
    explanation:
      'Luther Gulick’s POSDCORB acronym stands for Planning, Organizing, Staffing, Directing, Coordinating, Reporting, and Budgeting.',
    referenceLabel: 'Principles of Public Administration',
    status: 'published',
  },
  {
    id: 'mcq-6',
    topic: 'Loksewa Governance & Constitution',
    difficulty: 'exam_level',
    question: 'Which constitutional writ is issued by a higher court to compel a public official or body to perform a mandatory legal duty?',
    options: ['Habeas Corpus', 'Mandamus', 'Quo Warranto', 'Prohibition'],
    correctIndex: 1,
    explanation:
      'Mandamus ("we command") directs a public authority or lower body to fulfill a statutory duty it has failed or refused to perform.',
    referenceLabel: 'Constitution of Nepal — Articles 133 & 144',
    status: 'published',
  },
];
