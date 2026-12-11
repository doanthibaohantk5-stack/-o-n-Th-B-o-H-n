import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Gamepad2,
  Heart,
  HelpCircle,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Trophy,
  User,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { AuthModal } from './components/AuthModal';
import { FlappyCanvas, QuizResolutionSignal } from './components/FlappyCanvas';
import { FlashcardReview } from './components/FlashcardReview';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { QuizOverlay } from './components/QuizOverlay';
import { RadicalCodex } from './components/RadicalCodex';
import { RulesAndScoringPanel } from './components/RulesAndScoringPanel';
import { RADICALS_25 } from './data/radicals';
import { GameState, PlayerProfile, QuizQuestion, RunSummary } from './types/game';
import { soundFX } from './utils/sound';
import {
  countMasteredRadicals,
  getActivePlayer,
  getMostMissedRadicals,
  loadProfiles,
  loadSoundMuted,
  loginPlayerWithServer,
  recordGameRunForPlayer,
  recordRadicalAnswerForPlayer,
  saveSoundMuted,
  submitRunToServer,
  syncLocalProfilesToServer,
} from './utils/storage';

type MobileTab = 'play' | 'codex' | 'flashcard' | 'leaderboard' | 'rules';
type DesktopPanelTab = 'codex' | 'flashcard' | 'leaderboard' | 'rules';

interface ActiveQuiz {
  pipeId: number;
  question: QuizQuestion;
}

function getMedalForScore(score: number): { label: string; bg: string; text: string } | null {
  if (score >= 500) return { label: 'Bạch Kim', bg: 'bg-[#E0F2FE]', text: 'text-[#0369A1]' };
  if (score >= 300) return { label: 'Vàng', bg: 'bg-[#FEF3C7]', text: 'text-[#B45309]' };
  if (score >= 150) return { label: 'Bạc', bg: 'bg-[#F1F5F9]', text: 'text-[#334155]' };
  if (score >= 50) return { label: 'Đồng', bg: 'bg-[#FFEDD5]', text: 'text-[#9A3412]' };
  return null;
}

export default function App() {
  const [activePlayer, setActivePlayer] = useState<PlayerProfile | null>(() => getActivePlayer());
  const [muted, setMuted] = useState<boolean>(() => {
    const m = loadSoundMuted();
    soundFX.setMuted(m);
    return m;
  });

  const [gameState, setGameState] = useState<GameState>('TITLE');
  const [runKey, setRunKey] = useState(1);

  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [pipesCleared, setPipesCleared] = useState(0);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizTotal, setQuizTotal] = useState(0);
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [quizResolution, setQuizResolution] = useState<QuizResolutionSignal | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const [mobileTab, setMobileTab] = useState<MobileTab>('play');
  const [desktopTab, setDesktopTab] = useState<DesktopPanelTab>('codex');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.location.hash === '#admin' || new URLSearchParams(window.location.search).get('admin') === '1';
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [flashcardModalDeck, setFlashcardModalDeck] = useState<'all' | 'weak' | null>(null);
  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);

  const [inlineFullName, setInlineFullName] = useState('');
  const [inlineLoginError, setInlineLoginError] = useState<string | null>(null);
  const [inlineLoggingIn, setInlineLoggingIn] = useState(false);

  useEffect(() => {
    syncLocalProfilesToServer().then(() => {
      setLeaderboardRefreshKey((k) => k + 1);
    });
  }, []);

  const runStatsRef = useRef({
    score: 0,
    pipesCleared: 0,
    quizCorrect: 0,
    quizTotal: 0,
    maxStreak: 0,
    unlockedRadicals: [] as number[],
    missedRadicalsInRun: [] as number[],
  });

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.setMuted(next);
    saveSoundMuted(next);
    if (!next) soundFX.playClick();
  };

  const resetRunCounters = useCallback(() => {
    setScore(0);
    setHearts(3);
    setStreak(0);
    setMaxStreak(0);
    setPipesCleared(0);
    setQuizCorrect(0);
    setQuizTotal(0);
    setActiveQuiz(null);
    setQuizResolution(null);
    setRunSummary(null);
    runStatsRef.current = {
      score: 0,
      pipesCleared: 0,
      quizCorrect: 0,
      quizTotal: 0,
      maxStreak: 0,
      unlockedRadicals: [],
      missedRadicalsInRun: [],
    };
  }, []);

  const startNewGame = useCallback(() => {
    if (!activePlayer) {
      setAuthModalOpen(true);
      return;
    }
    resetRunCounters();
    setRunKey((k) => k + 1);
    setGameState('PLAYING');
    soundFX.playClick();
  }, [activePlayer, resetRunCounters]);

  const returnToTitle = () => {
    soundFX.playClick();
    resetRunCounters();
    setRunKey((k) => k + 1);
    setGameState('TITLE');
  };

  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inlineLoggingIn) return;
    soundFX.playClick();
    setInlineLoggingIn(true);
    setInlineLoginError(null);
    const res = await loginPlayerWithServer(inlineFullName);
    setInlineLoggingIn(false);
    if (!res.ok) {
      setInlineLoginError(res.error);
      return;
    }
    setInlineFullName('');
    setActivePlayer(res.profile);
    setLeaderboardRefreshKey((k) => k + 1);
  };

  const handleTriggerQuiz = useCallback((pipeId: number, question: QuizQuestion) => {
    setActiveQuiz({ pipeId, question });
    setGameState('QUIZ_GATE');
  }, []);

  const handleQuizResolve = useCallback(
    (correct: boolean, timeRemainingRatio: number) => {
      if (!activeQuiz) return;

      const radicalId = activeQuiz.question.radical.id;
      const nextTotal = runStatsRef.current.quizTotal + 1;
      let nextCorrect = runStatsRef.current.quizCorrect;
      let nextStreak = streak;
      let pointsDelta = 0;

      if (correct) {
        nextCorrect += 1;
        nextStreak = streak + 1;
        const basePoints = 15;
        const comboBonus = Math.min(15, (nextStreak - 1) * 3);
        const speedBonus = timeRemainingRatio > 0.5 ? 5 : 0;
        pointsDelta = basePoints + comboBonus + speedBonus;

        if (!runStatsRef.current.unlockedRadicals.includes(radicalId)) {
          runStatsRef.current.unlockedRadicals.push(radicalId);
        }
      } else {
        nextStreak = 0;
        runStatsRef.current.missedRadicalsInRun.push(radicalId);
      }

      const nextMaxStreak = Math.max(runStatsRef.current.maxStreak, nextStreak);
      const nextScore = runStatsRef.current.score + pointsDelta;

      runStatsRef.current.quizTotal = nextTotal;
      runStatsRef.current.quizCorrect = nextCorrect;
      runStatsRef.current.maxStreak = nextMaxStreak;
      runStatsRef.current.score = nextScore;

      setQuizTotal(nextTotal);
      setQuizCorrect(nextCorrect);
      setStreak(nextStreak);
      setMaxStreak(nextMaxStreak);
      setScore(nextScore);

      if (activePlayer) {
        const updatedProfile = recordRadicalAnswerForPlayer(
          activePlayer.id,
          radicalId,
          correct
        );
        if (updatedProfile) {
          setActivePlayer(updatedProfile);
        }
      }

      const signal: QuizResolutionSignal = {
        pipeId: activeQuiz.pipeId,
        correct,
        pointsDelta,
        nonce: Date.now(),
      };

      setActiveQuiz(null);
      setGameState('PLAYING');
      setQuizResolution(signal);
    },
    [activeQuiz, activePlayer, streak]
  );

  const handlePipeCleared = useCallback((points: number) => {
    runStatsRef.current.pipesCleared += 1;
    runStatsRef.current.score += points;
    setPipesCleared(runStatsRef.current.pipesCleared);
    setScore(runStatsRef.current.score);
  }, []);

  const handleGameOver = useCallback(
    (finalPipesCleared: number) => {
      setActiveQuiz(null);
      setGameState('GAME_OVER');

      const summaryBase = {
        score: runStatsRef.current.score,
        pipesCleared: Math.max(finalPipesCleared, runStatsRef.current.pipesCleared),
        quizCorrect: runStatsRef.current.quizCorrect,
        quizTotal: runStatsRef.current.quizTotal,
        maxStreak: runStatsRef.current.maxStreak,
        unlockedRadicals: runStatsRef.current.unlockedRadicals,
        missedRadicalsInRun: runStatsRef.current.missedRadicalsInRun,
      };

      let isNewBest = false;
      if (activePlayer) {
        const res = recordGameRunForPlayer(activePlayer.id, summaryBase);
        if (res) {
          setActivePlayer(res.profile);
          isNewBest = res.isNewBest;
          submitRunToServer(res.profile, summaryBase).then(() => {
            setLeaderboardRefreshKey((k) => k + 1);
          });
        }
      }

      setRunSummary({
        ...summaryBase,
        isNewBest,
      });
    },
    [activePlayer]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === 'Enter' &&
        gameState === 'GAME_OVER' &&
        !authModalOpen &&
        !flashcardModalDeck &&
        activePlayer
      ) {
        e.preventDefault();
        startNewGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, authModalOpen, flashcardModalDeck, activePlayer, startNewGame]);

  const activeFlight =
    gameState === 'PLAYING' || gameState === 'QUIZ_GATE' || gameState === 'PAUSED';
  const playerMastered = countMasteredRadicals(activePlayer);
  const playerAccuracy =
    activePlayer && activePlayer.totalQuestions > 0
      ? Math.round((activePlayer.totalCorrect / activePlayer.totalQuestions) * 100)
      : 0;

  const topMissedOverall = useMemo(() => getMostMissedRadicals(activePlayer), [activePlayer]);
  const missedInThisRun = useMemo(() => {
    if (!runSummary || runSummary.missedRadicalsInRun.length === 0) return [];
    const counts = new Map<number, number>();
    for (const id of runSummary.missedRadicalsInRun) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, count]) => ({
        radical: RADICALS_25.find((r) => r.id === id)!,
        count,
      }))
      .filter((x) => Boolean(x.radical));
  }, [runSummary]);

  const savedProfileCount = Object.keys(loadProfiles()).length;
  const medal = runSummary ? getMedalForScore(runSummary.score) : null;

  return (
    <div className="min-h-dvh flex flex-col bg-[#1E1A1D] text-[#FAF4D3]">
      {/* Compact Top Header */}
      <header className="sticky top-0 z-30 h-14 px-4 bg-[#2B2129]/95 backdrop-blur-sm border-b-2 border-[#3B2322] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/image_e981b36d.png"
            alt="Biểu tượng chim Flappy Skills"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded border-2 border-[#3B2322] object-cover pixel-art shrink-0 bg-[#70C5CE]"
          />
          <span className="font-arcade font-bold text-lg tracking-tight text-[#FCE31D] whitespace-nowrap shrink-0">
            Flappy Skills
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              setAdminModalOpen(true);
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border-2 border-[#473644] bg-[#362A34] hover:bg-[#473644] text-[#FCE31D] cursor-pointer"
            aria-label="Quản trị riêng"
            title="Quản trị riêng"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border-2 border-[#473644] bg-[#362A34] hover:bg-[#473644] text-[#FAF4D3] cursor-pointer"
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              setAuthModalOpen(true);
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg border-2 font-arcade font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activePlayer
                ? 'bg-[#73BF2E] border-[#24420A] text-white hover:bg-[#65AB26]'
                : 'bg-[#F59E0B] border-[#3B2322] text-[#2C1E26] hover:bg-[#FBBF24]'
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[130px] truncate">
              {activePlayer ? activePlayer.username : 'Đăng nhập'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 py-3 lg:px-6 lg:py-6 flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 items-start">
        {/* Game Stage Column */}
        <section
          className={`w-full lg:col-span-5 flex flex-col items-center ${
            mobileTab === 'play' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Fixed 3-Lives Status Strip */}
          <div className="w-full max-w-[390px] mb-2.5 px-3 py-2 bg-[#2B2129] border-2 border-[#3B2322] rounded-xl flex items-center justify-between gap-2 text-xs font-arcade font-bold">
            <div className="flex items-center gap-1.5 text-[#FCE31D]">
              <Heart className="w-4 h-4 fill-[#EF4444] text-[#EF4444]" />
              <span>Chế độ 3 Mạng</span>
            </div>
            <span className="text-[#D6CCBE] truncate max-w-[190px]">
              {activePlayer ? activePlayer.username : 'Chưa đăng nhập họ tên'}
            </span>
          </div>

          {/* Arcade Game Viewport */}
          <div className="relative w-full max-w-[390px] aspect-[360/600] max-h-[calc(100dvh-180px)] lg:max-h-[650px] rounded-2xl overflow-hidden border-4 border-[#3B2322] shadow-[0_10px_0_0_#120C10] bg-[#70C5CE]">
            <FlappyCanvas
              gameState={gameState}
              profile={activePlayer}
              runKey={runKey}
              quizResolution={quizResolution}
              onTriggerQuiz={handleTriggerQuiz}
              onPipeCleared={handlePipeCleared}
              onHeartChange={setHearts}
              onGameOver={handleGameOver}
            />

            {/* In-Flight HUD */}
            {gameState !== 'TITLE' && (
              <div className="absolute inset-x-0 top-0 z-20 p-3 flex items-start justify-between pointer-events-none">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1 bg-[#2B2129]/85 border-2 border-[#3B2322] rounded-lg px-2 py-1">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Heart
                        key={i}
                        className={`w-4 h-4 ${
                          i < hearts
                            ? 'fill-[#EF4444] text-[#3B2322]'
                            : 'fill-[#473644] text-[#2B2129]'
                        }`}
                      />
                    ))}
                  </div>
                  {streak >= 2 && (
                    <span className="text-xs font-pixel text-[#FCE31D] pixel-text-shadow">
                      COMBO x{streak}
                    </span>
                  )}
                </div>

                <div className="text-center">
                  <span className="font-pixel text-4xl font-bold text-white pixel-text-shadow tabular-nums leading-none">
                    {score}
                  </span>
                </div>

                <div className="pointer-events-auto">
                  {gameState === 'PLAYING' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playClick();
                        setGameState('PAUSED');
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#FAF4D3] border-2 border-[#3B2322] text-[#2C1E26] cursor-pointer"
                      aria-label="Tạm dừng"
                    >
                      <Pause className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TITLE OVERLAY: Mandatory Login -> Rules + 25 Radicals Reference Table + Flashcard + Start */}
            {gameState === 'TITLE' && (
              <div className="absolute inset-0 z-20 flex flex-col justify-between p-3 bg-gradient-to-b from-[#1E1A1D]/30 via-[#1E1A1D]/20 to-[#1E1A1D]/85 overflow-y-auto">
                <div className="text-center pt-0.5">
                  <h1 className="font-pixel text-3xl font-bold text-white pixel-text-shadow tracking-wide leading-none">
                    FLAPPY SKILLS
                  </h1>
                  <p className="mt-1 text-[11px] font-arcade font-bold text-[#2C1E26] bg-[#FAF4D3]/95 border-2 border-[#3B2322] rounded-lg px-2.5 py-0.5 inline-block">
                    25 Bộ thủ đầu tiên · 3 Mạng
                  </p>
                </div>

                <div className="w-full space-y-2 mt-2">
                  {!activePlayer ? (
                    <div className="pixel-panel rounded-xl p-3.5 text-[#2C1E26] space-y-2.5">
                      <div>
                        <h2 className="font-arcade font-bold text-sm text-[#2C1E26]">
                          Đăng nhập Họ và tên để chơi
                        </h2>
                        <p className="text-[11px] text-[#6E4939] mt-0.5">
                          Bắt buộc nhập họ tên để xem bảng bộ thủ, lưu điểm xếp hạng và thống kê từ hay sai.
                        </p>
                      </div>

                      <form onSubmit={handleInlineLogin} className="space-y-2">
                        <input
                          type="text"
                          value={inlineFullName}
                          onChange={(e) => setInlineFullName(e.target.value)}
                          placeholder="Nhập họ và tên (VD: Nguyễn Minh Anh)"
                          maxLength={40}
                          required
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFDF2] border-2 border-[#3B2322] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                        />
                        {inlineLoginError && (
                          <p className="text-xs font-semibold text-[#B91C1C]">
                            {inlineLoginError}
                          </p>
                        )}
                        <button
                          type="submit"
                          className="pixel-btn w-full min-h-[46px] px-4 py-2 rounded-lg bg-[#73BF2E] hover:bg-[#65AB26] text-white font-arcade font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>Xác nhận Họ và tên</span>
                        </button>
                      </form>

                      {savedProfileCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setAuthModalOpen(true)}
                          className="w-full min-h-[38px] text-xs font-bold text-[#543847] underline cursor-pointer"
                        >
                          Hoặc chọn từ {savedProfileCount} hồ sơ đã lưu / đăng nhập có PIN
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Pre-game Rules + 25 Radicals Reference Table */}
                      <div className="pixel-panel rounded-xl p-3 text-[#2C1E26] space-y-2">
                        {/* Compact Rules */}
                        <div className="bg-[#FEF3C7] border-2 border-[#D97706] rounded-lg px-2.5 py-2 text-[11px] leading-snug text-[#78350F]">
                          <p className="font-arcade font-bold text-[#543847] mb-0.5">
                            Luật chơi 3 Mạng:
                          </p>
                          <p>
                            Chạm để bay qua ống. Gặp <strong>Cổng Bộ Thủ</strong>, chọn đúng trong <strong>7.5s</strong> (+15đ + combo +10đ/ống). Sai hoặc chạm ống trừ <strong>1 Tim</strong>.
                          </p>
                        </div>

                        {/* 25 Radicals Table Preview before playing */}
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <h2 className="font-arcade font-bold text-xs text-[#543847]">
                              Bảng 25 bộ thủ cần nhớ trước khi bay
                            </h2>
                            <span className="text-[11px] font-bold text-[#6E4939] tabular-nums">
                              Cuộn để xem đủ 25
                            </span>
                          </div>

                          <div className="max-h-[195px] overflow-y-auto bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg divide-y divide-[#DED895]">
                            {RADICALS_25.map((r) => (
                              <div
                                key={r.id}
                                className="px-2.5 py-1.5 flex items-center gap-2 text-xs"
                              >
                                <span className="w-5 text-[11px] font-bold text-[#7D6C5A] tabular-nums shrink-0">
                                  {r.id}.
                                </span>
                                <span className="w-7 text-center font-hanzi text-lg font-bold text-[#2C1E26] shrink-0">
                                  {r.char}
                                </span>
                                <div className="min-w-0 flex-1 leading-tight">
                                  <span className="font-arcade font-bold text-[#2C1E26]">
                                    {r.hanViet}
                                  </span>{' '}
                                  <span className="text-[#6E4939]">({r.pinyin})</span>
                                  {r.variant ? (
                                    <span className="text-[#6E4939]"> ({r.variant})</span>
                                  ) : null}
                                  <span className="text-[#4A372F]"> = {r.meaning}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Pre-Game Actions: Flashcard Review + Start Game */}
                      <div className="grid grid-cols-5 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            setFlashcardModalDeck('all');
                          }}
                          className="pixel-btn col-span-2 min-h-[48px] px-2 py-2 rounded-xl bg-[#FCE31D] hover:bg-[#FACC15] text-[#2C1E26] font-arcade font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Layers className="w-4 h-4 shrink-0" />
                          <span>Ôn Flashcard</span>
                        </button>

                        <button
                          type="button"
                          onClick={startNewGame}
                          className="pixel-btn col-span-3 min-h-[48px] px-3 py-2 rounded-xl bg-[#E86101] hover:bg-[#D95700] text-white font-arcade font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current shrink-0" />
                          <span>Bắt đầu chơi!</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* PAUSED OVERLAY */}
            {gameState === 'PAUSED' && (
              <div className="absolute inset-0 z-30 bg-black/60 backdrop-blur-xs flex items-center justify-center p-5">
                <div className="pixel-panel w-full max-w-xs rounded-xl p-5 text-[#2C1E26] text-center space-y-3">
                  <h2 className="font-pixel text-2xl font-bold">TẠM DỪNG</h2>
                  <p className="text-xs text-[#6E4939] tabular-nums">
                    Điểm hiện tại: {score} · Còn {hearts}/3 tim
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.playClick();
                      setGameState('PLAYING');
                    }}
                    className="pixel-btn w-full min-h-[46px] rounded-lg bg-[#73BF2E] text-white font-arcade font-bold text-sm cursor-pointer"
                  >
                    Tiếp tục bay
                  </button>
                  <button
                    type="button"
                    onClick={returnToTitle}
                    className="pixel-btn w-full min-h-[44px] rounded-lg bg-[#FFFDF2] text-[#2C1E26] font-arcade font-bold text-sm cursor-pointer"
                  >
                    Xem bảng bộ thủ & luật
                  </button>
                </div>
              </div>
            )}

            {/* QUIZ GATE OVERLAY */}
            {gameState === 'QUIZ_GATE' && activeQuiz && (
              <QuizOverlay
                question={activeQuiz.question}
                streak={streak}
                onResolve={handleQuizResolve}
              />
            )}

            {/* GAME OVER OVERLAY */}
            {gameState === 'GAME_OVER' && runSummary && (
              <div className="absolute inset-0 z-30 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
                <div className="pixel-panel w-full max-h-full overflow-y-auto rounded-xl p-4 text-[#2C1E26] space-y-3">
                  <div className="text-center">
                    <h2 className="font-pixel text-3xl font-bold text-[#E86101]">
                      KẾT THÚC
                    </h2>
                    <p className="text-xs text-[#6E4939] mt-0.5">
                      Đã cập nhật điểm lên Bảng xếp hạng cho {activePlayer?.username}
                    </p>
                  </div>

                  {/* Scoreboard */}
                  <div className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-3 grid grid-cols-2 gap-3 items-center">
                    <div className="text-center border-r-2 border-[#DED895] pr-2">
                      <p className="text-[11px] font-bold text-[#6E4939]">HUY CHƯƠNG</p>
                      {medal ? (
                        <div
                          className={`mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[#3B2322] text-xs font-bold ${medal.bg} ${medal.text}`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>{medal.label}</span>
                        </div>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#7D6C5A]">Đạt 50đ để mở</p>
                      )}
                    </div>

                    <div className="space-y-1 text-right tabular-nums">
                      <div>
                        <p className="text-[11px] font-bold text-[#6E4939]">ĐIỂM LƯỢT NÀY</p>
                        <p className="font-pixel text-2xl font-bold text-[#2C1E26] leading-none">
                          {runSummary.score}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-[#6E4939]">
                          KỶ LỤC {runSummary.isNewBest ? '· MỚI!' : ''}
                        </p>
                        <p className="font-pixel text-lg font-bold text-[#15803D] leading-none">
                          {activePlayer ? activePlayer.bestScore : runSummary.score}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Stats breakdown */}
                  <div className="grid grid-cols-3 gap-2 text-center tabular-nums text-xs">
                    <div className="bg-[#DED895] border-2 border-[#3B2322] rounded-lg py-1.5 px-1">
                      <p className="font-pixel text-base font-bold">{runSummary.pipesCleared}</p>
                      <p className="text-[11px] text-[#543847]">Ống vượt</p>
                    </div>
                    <div className="bg-[#DED895] border-2 border-[#3B2322] rounded-lg py-1.5 px-1">
                      <p className="font-pixel text-base font-bold">
                        {runSummary.quizCorrect}/{runSummary.quizTotal}
                      </p>
                      <p className="text-[11px] text-[#543847]">Câu đúng</p>
                    </div>
                    <div className="bg-[#DED895] border-2 border-[#3B2322] rounded-lg py-1.5 px-1">
                      <p className="font-pixel text-base font-bold">{runSummary.maxStreak}</p>
                      <p className="text-[11px] text-[#543847]">Chuỗi max</p>
                    </div>
                  </div>

                  {/* Missed Radicals Feedback Section */}
                  <div className="bg-[#FEE2E2] border-2 border-[#B91C1C] rounded-lg p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-arcade font-bold text-[#7F1D1D] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {missedInThisRun.length > 0
                            ? `Bộ thủ sai lượt này (${missedInThisRun.length})`
                            : topMissedOverall.length > 0
                              ? 'Từ bạn hay sai nhất'
                              : 'Thống kê từ hay sai'}
                        </span>
                      </p>
                      {(missedInThisRun.length > 0 || topMissedOverall.length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playClick();
                            setFlashcardModalDeck('weak');
                          }}
                          className="text-[11px] font-bold underline text-[#991B1B] cursor-pointer"
                        >
                          Ôn bằng Flashcard
                        </button>
                      )}
                    </div>

                    {missedInThisRun.length > 0 ? (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {missedInThisRun.map(({ radical, count }) => (
                          <div
                            key={radical.id}
                            className="bg-[#FFFDF2] border border-[#B91C1C]/40 rounded px-2 py-1 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate">
                              <strong className="font-hanzi text-base mr-1">{radical.char}</strong>
                              <strong>{radical.hanViet}</strong> ({radical.pinyin}) = {radical.meaning}
                            </span>
                            <span className="font-bold text-[#B91C1C] shrink-0 tabular-nums">
                              Sai {count}x
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : topMissedOverall.length > 0 ? (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {topMissedOverall.slice(0, 3).map((item) => (
                          <div
                            key={item.radical.id}
                            className="bg-[#FFFDF2] border border-[#B91C1C]/40 rounded px-2 py-1 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate">
                              <strong className="font-hanzi text-base mr-1">{item.radical.char}</strong>
                              <strong>{item.radical.hanViet}</strong> = {item.radical.meaning}
                            </span>
                            <span className="font-bold text-[#B91C1C] shrink-0 tabular-nums">
                              Sai {item.wrongCount} lần
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#14532D] bg-[#DCFCE7] rounded px-2 py-1 font-semibold">
                        Tuyệt vời! Bạn chưa trả lời sai bộ thủ nào.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="pixel-btn min-h-[46px] px-3 py-2 rounded-lg bg-[#73BF2E] hover:bg-[#65AB26] text-white font-arcade font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Chơi lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={returnToTitle}
                      className="pixel-btn min-h-[46px] px-3 py-2 rounded-lg bg-[#FFFDF2] hover:bg-[#FEF3C7] text-[#2C1E26] font-arcade font-bold text-sm cursor-pointer"
                    >
                      Bảng bộ thủ
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Companion Learning, Flashcard, Leaderboard & Rules Column */}
        <section
          className={`w-full lg:col-span-7 space-y-4 pb-20 lg:pb-0 ${
            mobileTab !== 'play' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Personal Stats Summary Bar */}
          <div className="pixel-panel-dark rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
            <div>
              <p className="text-[11px] text-[#C7BDB0]">Kỷ lục cá nhân</p>
              <p className="font-pixel text-xl font-bold text-[#FCE31D] mt-0.5">
                {activePlayer ? activePlayer.bestScore : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#C7BDB0]">Bộ thủ thuộc</p>
              <p className="font-pixel text-xl font-bold text-[#9CE659] mt-0.5">
                {activePlayer ? `${playerMastered}/25` : '0/25'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#C7BDB0]">Độ chính xác</p>
              <p className="font-pixel text-xl font-bold text-[#70C5CE] mt-0.5">
                {activePlayer && activePlayer.totalQuestions > 0 ? `${playerAccuracy}%` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#C7BDB0]">Từ hay sai</p>
              <p className="font-pixel text-xl font-bold text-[#FCA5A5] mt-0.5">
                {activePlayer ? topMissedOverall.length : '—'}
              </p>
            </div>
          </div>

          {/* Desktop Panel Switcher */}
          <div className="hidden lg:grid grid-cols-4 gap-1.5 p-1.5 bg-[#2B2129] border-2 border-[#3B2322] rounded-xl">
            {(
              [
                { id: 'codex', label: '25 Bộ thủ', icon: BookOpen },
                { id: 'flashcard', label: 'Flashcard', icon: Layers },
                { id: 'leaderboard', label: 'Xếp hạng', icon: Trophy },
                { id: 'rules', label: 'Luật & Điểm', icon: HelpCircle },
              ] as { id: DesktopPanelTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    setDesktopTab(t.id);
                  }}
                  className={`min-h-[44px] px-2.5 py-2 rounded-lg font-arcade font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    desktopTab === t.id
                      ? 'bg-[#FAF4D3] text-[#2C1E26]'
                      : 'text-[#D6CCBE] hover:bg-[#3B2E38]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Panel Content */}
          <div className="lg:max-h-[600px] lg:overflow-y-auto lg:pr-1">
            <div className="lg:hidden">
              {mobileTab === 'codex' && (
                <RadicalCodex
                  profile={activePlayer}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onOpenFlashcard={() => setMobileTab('flashcard')}
                />
              )}
              {mobileTab === 'flashcard' && <FlashcardReview profile={activePlayer} />}
              {mobileTab === 'leaderboard' && (
                <LeaderboardPanel
                  activePlayer={activePlayer}
                  refreshKey={leaderboardRefreshKey}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}
              {mobileTab === 'rules' && <RulesAndScoringPanel />}
            </div>

            <div className="hidden lg:block">
              {desktopTab === 'codex' && (
                <RadicalCodex
                  profile={activePlayer}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onOpenFlashcard={() => setDesktopTab('flashcard')}
                />
              )}
              {desktopTab === 'flashcard' && <FlashcardReview profile={activePlayer} />}
              {desktopTab === 'leaderboard' && (
                <LeaderboardPanel
                  activePlayer={activePlayer}
                  refreshKey={leaderboardRefreshKey}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              )}
              {desktopTab === 'rules' && <RulesAndScoringPanel />}
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      {!activeFlight && (
        <nav
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#2B2129]/95 backdrop-blur-md border-t-2 border-[#3B2322] grid grid-cols-5 items-center"
          aria-label="Điều hướng chính trên điện thoại"
        >
          {(
            [
              { id: 'play', label: 'Chơi', icon: Gamepad2 },
              { id: 'codex', label: 'Bộ thủ', icon: BookOpen },
              { id: 'flashcard', label: 'Thẻ nhớ', icon: Layers },
              { id: 'leaderboard', label: 'Xếp hạng', icon: Trophy },
              { id: 'rules', label: 'Luật', icon: HelpCircle },
            ] as { id: MobileTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  setMobileTab(tab.id);
                }}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[#FCE31D]' : 'text-[#C7BDB0] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-arcade font-bold whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Flashcard Review Modal (launched from Title or Game Over) */}
      {flashcardModalDeck && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Ôn tập bộ thủ bằng Flashcard"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto">
            <FlashcardReview
              profile={activePlayer}
              initialDeck={flashcardModalDeck}
              onClose={() => setFlashcardModalDeck(null)}
            />
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {authModalOpen && (
        <AuthModal
          activePlayer={activePlayer}
          onAuthChange={(player) => {
            setActivePlayer(player);
            resetRunCounters();
            setRunKey((k) => k + 1);
            setGameState('TITLE');
            setLeaderboardRefreshKey((k) => k + 1);
          }}
          onClose={() => setAuthModalOpen(false)}
        />
      )}

      {/* Owner-Only Admin Dashboard Modal */}
      {adminModalOpen && (
        <AdminDashboardModal
          token={adminToken}
          onTokenChange={setAdminToken}
          onLeaderboardMutated={() => setLeaderboardRefreshKey((k) => k + 1)}
          onClose={() => setAdminModalOpen(false)}
        />
      )}
    </div>
  );
}
