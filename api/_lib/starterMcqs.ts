/**
 * SERVER-ONLY starter MCQ bank containing answer keys (`correctIndex`) and
 * `explanation` strings.
 *
 * SECURITY: Never import this module from `src/` or any client-bundled file.
 * Public frontend views must consume `DEFAULT_PUBLIC_MCQS` from
 * `src/data/knowledgeDefaults.ts` or `/api/quiz/questions` (answer keys stripped).
 */
export interface StarterMcqSeedRecord {
  id: string;
  topic: string;
  difficulty: 'basic' | 'intermediate' | 'exam_level';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  referenceLabel: string;
  status: 'draft' | 'published';
}

export const DEFAULT_MCQS: StarterMcqSeedRecord[] = [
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
