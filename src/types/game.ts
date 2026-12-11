export type GameState = 'TITLE' | 'PLAYING' | 'QUIZ_GATE' | 'PAUSED' | 'GAME_OVER';

export type QuestionType = 'CHAR_TO_MEANING' | 'CHAR_TO_HANVIET' | 'MEANING_TO_CHAR';

export interface Radical {
  id: number;
  char: string;
  variant?: string;
  hanViet: string;
  pinyin: string;
  meaning: string;
  strokes: number;
}

export interface QuizOption {
  radicalId: number;
  label: string;
  subLabel?: string;
  isCharOption?: boolean;
}

export interface QuizQuestion {
  type: QuestionType;
  prompt: string;
  heroText: string;
  heroIsChar: boolean;
  hintText?: string;
  radical: Radical;
  options: QuizOption[];
  correctRadicalId: number;
}

export interface RadicalProgress {
  radicalId: number;
  attempts: number;
  correct: number;
  streak: number;
  lastReviewedAt: number;
}

export interface MissedRadicalStat {
  radical: Radical;
  wrongCount: number;
  attempts: number;
  accuracy: number;
}

export interface PlayerProfile {
  id: string;
  username: string;
  pin?: string;
  createdAt: number;
  lastLoginAt: number;
  bestScore: number;
  lastScore: number;
  totalGames: number;
  totalPipesCleared: number;
  totalQuestions: number;
  totalCorrect: number;
  bestStreak: number;
  radicalProgress: Record<number, RadicalProgress>;
}

export interface RunSummary {
  score: number;
  pipesCleared: number;
  quizCorrect: number;
  quizTotal: number;
  maxStreak: number;
  isNewBest: boolean;
  unlockedRadicals: number[];
  missedRadicalsInRun: number[];
}

export interface LeaderboardEntry {
  playerId: string;
  username: string;
  bestScore: number;
  lastScore: number;
  accuracy: number;
  masteredCount: number;
  bestStreak: number;
  totalGames: number;
  lastLoginAt: number;
}
