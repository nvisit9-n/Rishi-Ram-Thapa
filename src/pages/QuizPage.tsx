import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  Landmark,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { McqDifficulty, McqQuestion, PublicMcqQuestion, toPublicMcqQuestion } from '../data/knowledgeDefaults';
import { ServerQuizGradeItem, gradeQuizAnswersOnServer } from '../services/apiClient';
import { usePageSeo } from '../utils/seo';
import { PageBreadcrumbs } from '../components/PageBreadcrumbs';
import { QuizStudentRegistration } from '../components/QuizStudentRegistration';
import { StudentPublishedResults } from '../components/StudentPublishedResults';

interface QuizPageProps {
  questions: (PublicMcqQuestion | McqQuestion)[];
  isOwner: boolean;
  onManageMcqs: () => void;
}

type QuizPhase = 'setup' | 'active' | 'summary';

const DIFFICULTY_LABELS: Record<'all' | McqDifficulty, string> = {
  all: 'All Levels',
  basic: 'Basic',
  intermediate: 'Intermediate',
  exam_level: 'Exam Level',
};

export function QuizPage({ questions, isOwner, onManageMcqs }: QuizPageProps) {
  usePageSeo({
    title: 'MCQ Practice — Loksewa & Banking Quiz | Rishi Ram Thapa',
    description:
      'Interactive topic-wise MCQ practice for Loksewa Governance, Constitution of Nepal, Nepal Rastra Bank, Monetary Policy, and Management.',
    path: '/quiz',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Learning Hub', path: '/learning' },
      { name: 'MCQ Practice', path: '/quiz' },
    ],
  });

  const publishedPool = useMemo(
    () =>
      questions
        .filter((q) => isOwner || q.status === 'published')
        .map((q) => toPublicMcqQuestion(q)),
    [questions, isOwner]
  );

  const topicCounts = useMemo(() => {
    const map = new Map<string, number>();
    publishedPool.forEach((q) => {
      map.set(q.topic, (map.get(q.topic) || 0) + 1);
    });
    return map;
  }, [publishedPool]);

  const availableTopics = useMemo(
    () => ['All Topics', ...Array.from(new Set(publishedPool.map((q) => q.topic)))],
    [publishedPool]
  );

  const [selectedTopic, setSelectedTopic] = useState<string>('All Topics');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'all' | McqDifficulty>('all');
  const [questionLimit, setQuestionLimit] = useState<number>(10);
  const [phase, setPhase] = useState<QuizPhase>('setup');
  const [sessionQuestions, setSessionQuestions] = useState<PublicMcqQuestion[]>([]);
  const [attemptId, setAttemptId] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [gradedResults, setGradedResults] = useState<Record<string, ServerQuizGradeItem>>({});
  const [checkingAnswer, setCheckingAnswer] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [studentRegistered, setStudentRegistered] = useState(isOwner);
  const handleStudentReady = useCallback(() => setStudentRegistered(true), []);

  const candidatePool = useMemo(() => {
    return publishedPool.filter((q) => {
      const topicOk = selectedTopic === 'All Topics' || q.topic === selectedTopic;
      const diffOk = selectedDifficulty === 'all' || q.difficulty === selectedDifficulty;
      return topicOk && diffOk;
    });
  }, [publishedPool, selectedTopic, selectedDifficulty]);

  const startQuiz = () => {
    const chosen = candidatePool.slice(
      0,
      Math.min(questionLimit === 0 ? candidatePool.length : questionLimit, 100)
    );
    if (chosen.length === 0) return;
    setSessionQuestions(chosen);
    setAttemptId(crypto.randomUUID());
    setCurrentIndex(0);
    setAnswers({});
    setGradedResults({});
    setGradeError(null);
    setPhase('active');
  };

  const resetSetupFilters = () => {
    setSelectedTopic('All Topics');
    setSelectedDifficulty('all');
    setQuestionLimit(10);
  };

  const currentQuestion = sessionQuestions[currentIndex] || null;
  const selectedOption = currentQuestion ? answers[currentQuestion.id] : undefined;
  const currentGraded = currentQuestion ? gradedResults[currentQuestion.id] : undefined;
  const isCurrentValidated = Boolean(currentGraded);

  const handleSelectOption = (optionIndex: number) => {
    if (!currentQuestion || isCurrentValidated || checkingAnswer) return;
    setGradeError(null);
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIndex }));
  };

  const handleValidateCurrent = async () => {
    if (!currentQuestion || selectedOption === undefined || checkingAnswer) return;
    setGradeError(null);
    setCheckingAnswer(true);
    try {
      const res = await gradeQuizAnswersOnServer([
        { questionId: currentQuestion.id, selectedIndex: selectedOption },
      ], attemptId, sessionQuestions.length);
      if (!res.ok) {
        setGradeError(res.error);
        return;
      }
      const item = res.results[0];
      if (!item) {
        setGradeError('Unable to verify your answer right now. Please try again.');
        return;
      }
      setGradedResults((prev) => ({ ...prev, [currentQuestion.id]: item }));
    } finally {
      setCheckingAnswer(false);
    }
  };

  const handlePrevQuestion = () => {
    if (currentIndex <= 0) return;
    setGradeError(null);
    setCurrentIndex((prev) => prev - 1);
  };

  const handleNextQuestion = () => {
    setGradeError(null);
    if (currentIndex + 1 >= sessionQuestions.length) {
      setPhase('summary');
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const validatedCount = useMemo(
    () => sessionQuestions.filter((q) => Boolean(gradedResults[q.id])).length,
    [sessionQuestions, gradedResults]
  );

  const scoreCount = useMemo(() => {
    return sessionQuestions.reduce((acc, q) => {
      return acc + (gradedResults[q.id]?.correct ? 1 : 0);
    }, 0);
  }, [sessionQuestions, gradedResults]);

  const accuracyPct =
    sessionQuestions.length > 0
      ? Math.round((scoreCount / sessionQuestions.length) * 100)
      : 0;

  return (
    <div className="bg-white dark:bg-[#071021] min-h-[80vh] transition-colors">
      {/* Page Header */}
      <section className="border-b border-[#E8EDF4] dark:border-slate-800 bg-[var(--surface-soft)] dark:bg-[#0A1428] py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <PageBreadcrumbs
            items={[
              { label: 'Home', to: '/' },
              { label: 'Learning Hub', to: '/learning' },
              { label: 'MCQ Practice' },
            ]}
          />

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <div className="text-xs font-mono text-[var(--brand-accent)] dark:text-blue-400">
                Interactive Practice System
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white">
                Loksewa &amp; Banking MCQ Practice
              </h1>
              <p className="text-sm sm:text-base text-[#64748B] dark:text-slate-300 leading-relaxed max-w-2xl">
                Distraction-free topic-wise objective practice with instant answer verification, explanatory notes, reference citations, and full score review.
              </p>
            </div>

            {isOwner && (
              <button
                type="button"
                onClick={onManageMcqs}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage MCQ Bank ({publishedPool.length})</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-12 space-y-8">
        {!studentRegistered && <QuizStudentRegistration onReady={handleStudentReady} />}
        {studentRegistered && <StudentPublishedResults />}
        {studentRegistered && phase === 'setup' && (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-6 sm:p-8 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-6"
          >
            <div>
              <h2 className="text-xl font-bold text-[var(--brand-primary)] dark:text-white">
                Configure Practice Session
              </h2>
              <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400 tabular-nums">
                Choose your subject area and difficulty ({candidatePool.length} matching{' '}
                {candidatePool.length === 1 ? 'question' : 'questions'} ready).
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200">
                Topic
              </div>
              <div className="flex flex-wrap gap-2">
                {availableTopics.map((topic) => {
                  const count =
                    topic === 'All Topics'
                      ? publishedPool.length
                      : topicCounts.get(topic) || 0;
                  const active = selectedTopic === topic;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setSelectedTopic(topic)}
                      aria-pressed={active}
                      className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors tabular-nums ${
                        active
                          ? 'bg-[var(--brand-accent)] text-white'
                          : 'bg-white dark:bg-[#071021] text-[#64748B] dark:text-slate-300 border border-[#E8EDF4] dark:border-slate-700 hover:border-[var(--brand-accent)]/60'
                      }`}
                    >
                      {topic} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200">
                  Difficulty
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['all', 'basic', 'intermediate', 'exam_level'] as const).map((diff) => {
                    const active = selectedDifficulty === diff;
                    return (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setSelectedDifficulty(diff)}
                        aria-pressed={active}
                        className={`px-3 py-2 min-h-[36px] text-xs font-medium rounded-md transition-colors ${
                          active
                            ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                            : 'bg-white dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:border-[var(--brand-accent)]/60'
                        }`}
                      >
                        {DIFFICULTY_LABELS[diff]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200">
                  Questions per Set
                </div>
                <div className="flex flex-wrap gap-2">
                  {[5, 10, 20, 0].map((num) => {
                    const active = questionLimit === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setQuestionLimit(num)}
                        aria-pressed={active}
                        className={`px-3 py-2 min-h-[36px] text-xs font-medium rounded-md tabular-nums transition-colors ${
                          active
                            ? 'bg-[var(--brand-primary)] dark:bg-[var(--brand-accent)] text-white'
                            : 'bg-white dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:border-[var(--brand-accent)]/60'
                        }`}
                      >
                        {num === 0 ? 'All Matching' : `${num} Questions`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {candidatePool.length === 0 ? (
              <div className="p-4 rounded-md border border-dashed border-[#E8EDF4] dark:border-slate-700 bg-white dark:bg-[#071021] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs text-[#64748B] dark:text-slate-300">
                  No questions match this topic and difficulty combination. Reset to view all available questions.
                </span>
                <button
                  type="button"
                  onClick={resetSetupFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-accent)] rounded-md shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Filters</span>
                </button>
              </div>
            ) : (
              <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <span className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                  Ready:{' '}
                  <strong className="text-[var(--brand-primary)] dark:text-white">
                    {Math.min(
                      candidatePool.length,
                      questionLimit === 0 ? candidatePool.length : questionLimit
                    )}
                  </strong>{' '}
                  questions selected
                </span>
                <button
                  type="button"
                  onClick={startQuiz}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 rounded-md transition-opacity"
                >
                  <span>Start Practice Session</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {studentRegistered && phase === 'active' && currentQuestion && (
          <div
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-5 sm:p-8 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-6"
          >
            {/* Progress Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8EDF4] dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                  Question {currentIndex + 1} of {sessionQuestions.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>{currentQuestion.topic}</span>
                <span aria-hidden="true">·</span>
                <span>{DIFFICULTY_LABELS[currentQuestion.difficulty]}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Checked {validatedCount}/{sessionQuestions.length}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="text-xs font-semibold text-[#64748B] dark:text-slate-400 hover:text-[var(--brand-accent)] dark:hover:text-blue-400"
              >
                Exit Set
              </button>
            </div>

            {/* Linear Progress Bar */}
            <div
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={currentIndex + 1}
              aria-valuemin={1}
              aria-valuemax={sessionQuestions.length}
              aria-label="Practice session progress"
            >
              <div
                className="h-full bg-[var(--brand-accent)] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + 1) / sessionQuestions.length) * 100)}%`,
                }}
              />
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-[var(--brand-primary)] dark:text-white leading-snug break-words">
              {currentQuestion.question}
            </h2>

            {/* 4 Accessible Options */}
            <div className="space-y-3" role="radiogroup" aria-label="Answer options">
              {currentQuestion.options.map((optText, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = Boolean(currentGraded && idx === currentGraded.correctIndex);
                const letter = String.fromCharCode(65 + idx);

                let styleClasses =
                  'bg-[var(--surface-soft)] dark:bg-[#071021] border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)] text-[var(--brand-primary)] dark:text-slate-100';
                if (isCurrentValidated) {
                  if (isCorrect) {
                    styleClasses =
                      'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100';
                  } else if (isSelected && !isCorrect) {
                    styleClasses =
                      'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-950 dark:text-rose-100';
                  } else {
                    styleClasses =
                      'bg-[var(--surface-soft)] dark:bg-[#071021] border-[#E8EDF4] dark:border-slate-800 text-[#64748B] dark:text-slate-400 opacity-75';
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
                    disabled={isCurrentValidated}
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full text-left p-4 rounded-md border flex items-center justify-between gap-3 transition-colors min-h-[52px] ${styleClasses}`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-6 h-6 rounded border border-current/25 flex items-center justify-center font-mono text-xs font-bold shrink-0 mt-0.5">
                        {letter}
                      </span>
                      <span className="text-sm sm:text-base font-medium leading-relaxed break-words">
                        {optText}
                      </span>
                    </div>

                    {isCurrentValidated && isCorrect && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Correct</span>
                      </span>
                    )}
                    {isCurrentValidated && isSelected && !isCorrect && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-300 shrink-0">
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Incorrect</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {gradeError && (
              <div
                role="alert"
                className="p-3.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-200"
              >
                {gradeError}
              </div>
            )}

            {/* Server-Verified Explanation Box */}
            {isCurrentValidated && currentGraded && (
              <div className="p-4 sm:p-5 rounded-md bg-[var(--surface-soft)] dark:bg-[#071021] border border-[#E8EDF4] dark:border-slate-800 space-y-2">
                <div className="text-xs font-mono font-semibold text-[var(--brand-accent)] dark:text-blue-400">
                  Server-Verified Explanation &amp; Reference
                </div>
                <p className="text-sm text-[#252B36] dark:text-slate-200 leading-[1.7] break-words">
                  {currentGraded.explanation ||
                    'Verify this answer against the official syllabus and statutory reference.'}
                </p>
                {(currentGraded.referenceLabel || currentQuestion.referenceLabel) && (
                  <div className="text-xs text-[#64748B] dark:text-slate-400">
                    Reference: {currentGraded.referenceLabel || currentQuestion.referenceLabel}
                  </div>
                )}
              </div>
            )}

            {/* Active Action Controls */}
            <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={handlePrevQuestion}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-200 border border-[#E8EDF4] dark:border-slate-700 rounded-md hover:border-[var(--brand-accent)] disabled:opacity-40 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Previous Question</span>
              </button>

              {!isCurrentValidated ? (
                <button
                  type="button"
                  disabled={selectedOption === undefined || checkingAnswer}
                  onClick={() => void handleValidateCurrent()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[var(--brand-accent)] hover:opacity-95 disabled:opacity-40 rounded-md transition-opacity"
                >
                  <span>{checkingAnswer ? 'Checking...' : 'Check Answer'}</span>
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

        {studentRegistered && phase === 'summary' && (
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
                <p className="text-sm text-slate-300 tabular-nums">
                  Topic: {selectedTopic} · {scoreCount} correct,{' '}
                  {sessionQuestions.length - scoreCount} incorrect. Review every item below.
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
                const graded = gradedResults[q.id];
                const isRight = Boolean(graded?.correct);
                return (
                  <div
                    key={q.id}
                    style={{ borderRadius: 'var(--radius-card)' }}
                    className="p-5 sm:p-6 bg-white dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                      <span className="font-mono text-[#64748B] dark:text-slate-400 tabular-nums">
                        Q{idx + 1} · {q.topic} · {DIFFICULTY_LABELS[q.difficulty]}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          graded
                            ? isRight
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {graded ? (
                          isRight ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Correct</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Incorrect</span>
                            </>
                          )
                        ) : (
                          <span>Not Checked</span>
                        )}
                      </span>
                    </div>

                    <div className="text-sm sm:text-base font-bold text-[var(--brand-primary)] dark:text-white leading-snug break-words">
                      {q.question}
                    </div>

                    <div className="text-xs sm:text-sm space-y-1 text-[#64748B] dark:text-slate-300">
                      <div>
                        Your answer:{' '}
                        <strong className="text-[var(--brand-primary)] dark:text-white">
                          {chosen !== undefined ? q.options[chosen] : 'Not answered'}
                        </strong>
                      </div>
                      {graded && (
                        <div>
                          Correct answer:{' '}
                          <strong className="text-emerald-700 dark:text-emerald-300">
                            {q.options[graded.correctIndex]}
                          </strong>
                        </div>
                      )}
                    </div>

                    {graded?.explanation && (
                      <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400 pt-2.5 border-t border-[#E8EDF4] dark:border-slate-800 leading-relaxed">
                        {graded.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Cross-Hub Navigation */}
        <div className="pt-4 border-t border-[#E8EDF4] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            to="/loksewa"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <BookOpen className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  Loksewa Notes
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Revise 5 &amp; 10-mark answers
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/nrb"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Landmark className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  NRB &amp; Banking
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Monetary tools &amp; BAFIA briefs
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/resources"
            style={{ borderRadius: 'var(--radius-card)' }}
            className="p-4 sm:p-5 bg-[var(--surface-soft)] dark:bg-[#0B1933] border border-[#E8EDF4] dark:border-slate-800 hover:border-[var(--brand-accent)]/60 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--brand-primary)] dark:text-white truncate">
                  Study Resources
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  Download PDFs &amp; study sheets
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
