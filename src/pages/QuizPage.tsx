import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { McqDifficulty, McqQuestion } from '../data/knowledgeDefaults';
import { usePageSeo } from '../utils/seo';

interface QuizPageProps {
  questions: McqQuestion[];
  isOwner: boolean;
  onManageMcqs: () => void;
}

type QuizPhase = 'setup' | 'active' | 'summary';

export function QuizPage({ questions, isOwner, onManageMcqs }: QuizPageProps) {
  usePageSeo({
    title: 'MCQ Practice — Loksewa & Banking Quiz | Rishi Ram Thapa',
    description:
      'Interactive topic-wise MCQ practice for Loksewa Governance, Constitution of Nepal, Nepal Rastra Bank, Monetary Policy, and Management.',
    path: '/quiz',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'MCQ Practice', path: '/quiz' },
    ],
  });

  const publishedPool = useMemo(
    () => questions.filter((q) => isOwner || q.status === 'published'),
    [questions, isOwner]
  );

  const availableTopics = useMemo(
    () => ['All Topics', ...Array.from(new Set(publishedPool.map((q) => q.topic)))],
    [publishedPool]
  );

  const [selectedTopic, setSelectedTopic] = useState<string>('All Topics');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'all' | McqDifficulty>('all');
  const [questionLimit, setQuestionLimit] = useState<number>(10);
  const [phase, setPhase] = useState<QuizPhase>('setup');
  const [sessionQuestions, setSessionQuestions] = useState<McqQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedCurrent, setSubmittedCurrent] = useState<boolean>(false);

  const candidatePool = useMemo(() => {
    return publishedPool.filter((q) => {
      const topicOk = selectedTopic === 'All Topics' || q.topic === selectedTopic;
      const diffOk = selectedDifficulty === 'all' || q.difficulty === selectedDifficulty;
      return topicOk && diffOk;
    });
  }, [publishedPool, selectedTopic, selectedDifficulty]);

  const startQuiz = () => {
    const chosen = candidatePool.slice(0, questionLimit === 0 ? candidatePool.length : questionLimit);
    if (chosen.length === 0) return;
    setSessionQuestions(chosen);
    setCurrentIndex(0);
    setAnswers({});
    setSubmittedCurrent(false);
    setPhase('active');
  };

  const currentQuestion = sessionQuestions[currentIndex] || null;
  const selectedOption = currentQuestion ? answers[currentQuestion.id] : undefined;

  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion || submittedCurrent) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIndex }));
  };

  const handleValidateCurrent = () => {
    if (!currentQuestion || selectedOption === undefined) return;
    setSubmittedCurrent(true);
  };

  const handleNextQuestion = () => {
    if (currentIndex + 1 >= sessionQuestions.length) {
      setPhase('summary');
    } else {
      setCurrentIndex((prev) => prev + 1);
      setSubmittedCurrent(false);
    }
  };

  const scoreCount = useMemo(() => {
    return sessionQuestions.reduce((acc, q) => {
      return acc + (answers[q.id] === q.correctIndex ? 1 : 0);
    }, 0);
  }, [sessionQuestions, answers]);

  const accuracyPct =
    sessionQuestions.length > 0
      ? Math.round((scoreCount / sessionQuestions.length) * 100)
      : 0;

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      <section className="border-b border-slate-200/80 dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="text-xs font-mono text-[var(--brand-accent)]">
              Interactive Practice System
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--brand-primary)] dark:text-white">
              Loksewa &amp; Banking MCQ Practice
            </h1>
            <p className="text-sm sm:text-base text-[#687386] dark:text-slate-300 leading-relaxed">
              Topic-wise objective practice with instant answer verification, detailed explanations, reference citations, and full attempt summaries.
            </p>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={onManageMcqs}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Manage MCQ Bank ({publishedPool.length})</span>
            </button>
          )}
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-5 sm:px-8 py-10 lg:py-14">
        {phase === 'setup' && (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-6 sm:p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-6"
          >
            <div>
              <h2 className="text-xl font-bold text-[var(--brand-primary)] dark:text-white">
                Configure Practice Session
              </h2>
              <p className="mt-1 text-sm text-[#687386] dark:text-slate-400">
                Choose your subject area and question count ({candidatePool.length} matching questions ready).
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200">
                Topic
              </div>
              <div className="flex flex-wrap gap-2">
                {availableTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setSelectedTopic(topic)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                      selectedTopic === topic
                        ? 'bg-[var(--brand-accent)] text-white'
                        : 'bg-white dark:bg-[#071021] text-[#687386] dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200">
                  Difficulty
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['all', 'basic', 'intermediate', 'exam_level'] as const).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setSelectedDifficulty(diff)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                        selectedDifficulty === diff
                          ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                          : 'bg-white dark:bg-[#071021] border border-slate-200 dark:border-slate-700 text-[#687386] dark:text-slate-300'
                      }`}
                    >
                      {diff === 'all' ? 'All Levels' : diff.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200">
                  Questions per Set
                </div>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 20, 0].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setQuestionLimit(num)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md tabular-nums ${
                        questionLimit === num
                          ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                          : 'bg-white dark:bg-[#071021] border border-slate-200 dark:border-slate-700 text-[#687386] dark:text-slate-300'
                      }`}
                    >
                      {num === 0 ? 'All Matching' : `${num} Questions`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                Ready: {Math.min(candidatePool.length, questionLimit === 0 ? candidatePool.length : questionLimit)} questions selected
              </span>
              <button
                type="button"
                disabled={candidatePool.length === 0}
                onClick={startQuiz}
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-40 rounded-md transition-opacity"
              >
                <span>Start Practice Session</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {phase === 'active' && currentQuestion && (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-6 sm:p-8 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-6"
          >
            {/* Progress Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-[#687386] dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-[var(--brand-accent)]">
                  Question {currentIndex + 1} of {sessionQuestions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{currentQuestion.topic}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{currentQuestion.difficulty.replace('_', ' ')}</span>
              </div>

              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="text-xs font-medium text-[#687386] hover:text-[var(--brand-accent)]"
              >
                Exit Set
              </button>
            </div>

            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[var(--brand-accent)] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + 1) / sessionQuestions.length) * 100)}%`,
                }}
              />
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-[var(--brand-primary)] dark:text-white leading-snug">
              {currentQuestion.question}
            </h2>

            {/* 4 Options */}
            <div className="space-y-3" role="radiogroup" aria-label="Answer options">
              {currentQuestion.options.map((optText, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = idx === currentQuestion.correctIndex;
                const letter = String.fromCharCode(65 + idx);

                let styleClasses =
                  'bg-[var(--surface-soft)] dark:bg-[#071021] border-slate-200 dark:border-slate-800 hover:border-[var(--brand-accent)]';
                if (submittedCurrent) {
                  if (isCorrect) {
                    styleClasses =
                      'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-100';
                  } else if (isSelected && !isCorrect) {
                    styleClasses =
                      'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-100';
                  } else {
                    styleClasses =
                      'bg-[var(--surface-soft)] dark:bg-[#071021] border-slate-200 dark:border-slate-800 opacity-70';
                  }
                } else if (isSelected) {
                  styleClasses =
                    'bg-[var(--brand-accent)]/10 border-[var(--brand-accent)] text-[var(--brand-primary)] dark:text-white';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={submittedCurrent}
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full text-left p-4 rounded-md border flex items-center justify-between gap-3 transition-colors min-h-[48px] ${styleClasses}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded border border-current/25 flex items-center justify-center font-mono text-xs font-bold shrink-0">
                        {letter}
                      </span>
                      <span className="text-sm font-medium">{optText}</span>
                    </div>

                    {submittedCurrent && isCorrect && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Correct</span>
                      </span>
                    )}
                    {submittedCurrent && isSelected && !isCorrect && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-300 shrink-0">
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Incorrect</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Instant Explanation Drawer */}
            {submittedCurrent && (
              <div className="p-4 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white">
                  Explanation
                </div>
                <p className="text-sm text-[#252B36] dark:text-slate-300 leading-relaxed">
                  {currentQuestion.explanation || 'Verify answer against official exam reference.'}
                </p>
                {currentQuestion.referenceLabel && (
                  <div className="text-xs text-[#687386] dark:text-slate-400">
                    Reference: {currentQuestion.referenceLabel}
                  </div>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-3">
              {!submittedCurrent ? (
                <button
                  type="button"
                  disabled={selectedOption === undefined}
                  onClick={handleValidateCurrent}
                  className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-40 rounded-md transition-opacity"
                >
                  <span>Check Answer</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
                >
                  <span>
                    {currentIndex + 1 >= sessionQuestions.length
                      ? 'View Attempt Summary'
                      : 'Next Question'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'summary' && (
          <div className="space-y-8">
            <div
              style={{ borderRadius: 'var(--radius-card)' }}
              className="p-6 sm:p-8 bg-[var(--brand-primary)] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-mono text-blue-300">Attempt Complete</div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                  Score: {scoreCount} / {sessionQuestions.length} ({accuracyPct}%)
                </h2>
                <p className="text-sm text-slate-300">
                  Topic: {selectedTopic} · Review every question and explanation below.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  type="button"
                  onClick={startQuiz}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md hover:opacity-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry Set</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('setup')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white border border-white/25 rounded-md hover:bg-white/10"
                >
                  <span>Change Topic</span>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {sessionQuestions.map((q, idx) => {
                const chosen = answers[q.id];
                const isRight = chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-6 bg-white dark:bg-[#0B1933] border border-slate-200/90 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-4 text-xs">
                      <span className="font-mono text-[#687386] dark:text-slate-400 tabular-nums">
                        Q{idx + 1} · {q.topic}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          isRight
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isRight ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Correct</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Incorrect</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="text-sm sm:text-base font-bold text-[var(--brand-primary)] dark:text-white">
                      {q.question}
                    </div>

                    <div className="text-xs space-y-1 text-[#687386] dark:text-slate-300">
                      <div>
                        Your answer:{' '}
                        <strong className="text-[var(--brand-primary)] dark:text-white">
                          {chosen !== undefined ? q.options[chosen] : 'Not answered'}
                        </strong>
                      </div>
                      <div>
                        Correct answer:{' '}
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          {q.options[q.correctIndex]}
                        </strong>
                      </div>
                    </div>

                    {q.explanation && (
                      <p className="text-xs sm:text-sm text-[#687386] dark:text-slate-400 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
