import React, { useEffect, useRef, useState } from 'react';
import { QuizOption, QuizQuestion } from '../types/game';
import { soundFX } from '../utils/sound';

interface QuizOverlayProps {
  question: QuizQuestion;
  streak: number;
  onResolve: (correct: boolean, timeRemainingRatio: number) => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];
const QUIZ_TIME_MS = 7500;

export const QuizOverlay: React.FC<QuizOverlayProps> = ({
  question,
  streak,
  onResolve,
}) => {
  const [ready, setReady] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(QUIZ_TIME_MS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [resultState, setResultState] = useState<'pending' | 'correct' | 'wrong' | 'timeout'>(
    'pending'
  );

  const resolvedRef = useRef(false);

  // 240ms input guard so rapid flap taps never mis-click an option
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 240);
    return () => clearTimeout(t);
  }, [question]);

  // Countdown timer
  useEffect(() => {
    if (resultState !== 'pending') return;
    const started = performance.now();
    const interval = setInterval(() => {
      const elapsed = performance.now() - started;
      const remaining = Math.max(0, QUIZ_TIME_MS - elapsed);
      setTimeLeftMs(remaining);
      if (remaining <= 0 && !resolvedRef.current) {
        resolvedRef.current = true;
        setResultState('timeout');
        soundFX.playWrong();
        setTimeout(() => {
          onResolve(false, 0);
        }, 850);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [resultState, onResolve]);

  const handleSelect = (option: QuizOption) => {
    if (!ready || resolvedRef.current) return;
    resolvedRef.current = true;
    setSelectedId(option.radicalId);

    const isCorrect = option.radicalId === question.correctRadicalId;
    const ratio = timeLeftMs / QUIZ_TIME_MS;

    if (isCorrect) {
      setResultState('correct');
      soundFX.playCorrect();
      setTimeout(() => {
        onResolve(true, ratio);
      }, 600);
    } else {
      setResultState('wrong');
      soundFX.playWrong();
      setTimeout(() => {
        onResolve(false, 0);
      }, 1050);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!ready || resolvedRef.current) return;
      const map: Record<string, number> = {
        Digit1: 0,
        KeyA: 0,
        Digit2: 1,
        KeyB: 1,
        Digit3: 2,
        KeyC: 2,
        Digit4: 3,
        KeyD: 3,
      };
      const idx = map[e.code];
      if (idx !== undefined && question.options[idx]) {
        e.preventDefault();
        handleSelect(question.options[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const progressPct = Math.max(0, Math.round((timeLeftMs / QUIZ_TIME_MS) * 100));
  const r = question.radical;

  return (
    <div
      className="absolute inset-x-0 bottom-0 z-30 p-3 bg-gradient-to-t from-[#1C1413]/95 via-[#1C1413]/85 to-transparent"
      role="dialog"
      aria-label="Câu hỏi vượt chướng ngại vật"
    >
      <div className="pixel-panel rounded-xl p-3.5 text-[#2C1E26]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-arcade font-bold text-[#6E4939]">
            <span>CỔNG BỘ THỦ #{r.id}</span>
            {streak > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#D97706]">Chuỗi x{streak}</span>
              </>
            )}
          </div>
          <span className="text-xs font-pixel tabular-nums text-[#543847]">
            {(timeLeftMs / 1000).toFixed(1)}s
          </span>
        </div>

        <div className="w-full h-2.5 bg-[#DED895] border-2 border-[#3B2322] rounded-sm overflow-hidden mb-2.5">
          <div
            className={`h-full transition-all duration-75 ${
              progressPct > 45
                ? 'bg-[#73BF2E]'
                : progressPct > 22
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#EF4444]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center gap-3 bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg px-3 py-2 mb-2.5">
          {question.heroIsChar ? (
            <div className="w-14 h-14 shrink-0 flex items-center justify-center bg-[#DED895] border-2 border-[#3B2322] rounded-lg font-hanzi text-4xl font-bold text-[#2C1E26]">
              {question.heroText}
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#6E4939]">{question.prompt}</p>
            {!question.heroIsChar ? (
              <p className="font-arcade font-bold text-base text-[#2C1E26] leading-snug mt-0.5">
                {question.heroText}
              </p>
            ) : (
              <p className="text-xs text-[#6E4939] mt-0.5">{question.hintText}</p>
            )}
          </div>
        </div>

        <div
          className={`grid gap-2 ${
            question.type === 'MEANING_TO_CHAR' ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {question.options.map((opt, idx) => {
            const isSelected = selectedId === opt.radicalId;
            const isCorrectOpt = opt.radicalId === question.correctRadicalId;

            let btnStyle =
              'bg-[#FFFDF2] hover:bg-[#FEF3C7] text-[#2C1E26] border-[#3B2322]';
            if (resultState !== 'pending') {
              if (isCorrectOpt) {
                btnStyle = 'bg-[#73BF2E] text-white border-[#24420A]';
              } else if (isSelected) {
                btnStyle = 'bg-[#EF4444] text-white border-[#7F1D1D]';
              } else {
                btnStyle = 'bg-[#E5DEC0] text-[#7D6C5A] border-[#9E9375] opacity-75';
              }
            }

            return (
              <button
                key={opt.radicalId}
                type="button"
                disabled={!ready || resultState !== 'pending'}
                onClick={() => handleSelect(opt)}
                className={`pixel-btn rounded-lg min-h-[46px] px-3 py-2 flex items-center gap-2.5 text-left transition-colors ${btnStyle} ${
                  !ready ? 'opacity-80 cursor-wait' : 'cursor-pointer'
                }`}
              >
                <span className="w-6 h-6 shrink-0 flex items-center justify-center rounded bg-[#3B2322] text-[#FAF4D3] font-pixel text-xs">
                  {OPTION_KEYS[idx]}
                </span>
                {opt.isCharOption ? (
                  <span className="flex items-baseline gap-1.5 font-hanzi text-2xl font-bold leading-none">
                    {opt.label}
                    {opt.subLabel && (
                      <span className="text-sm font-sans opacity-80">{opt.subLabel}</span>
                    )}
                  </span>
                ) : (
                  <span className="font-semibold text-sm leading-tight">{opt.label}</span>
                )}
              </button>
            );
          })}
        </div>

        {resultState !== 'pending' && (
          <div
            className={`mt-2.5 px-3 py-1.5 rounded border-2 text-xs font-semibold flex items-center justify-between gap-2 ${
              resultState === 'correct'
                ? 'bg-[#DCFCE7] border-[#15803D] text-[#14532D]'
                : 'bg-[#FEE2E2] border-[#B91C1C] text-[#7F1D1D]'
            }`}
          >
            <span>
              {resultState === 'correct'
                ? 'Chính xác! '
                : resultState === 'timeout'
                  ? 'Hết giờ (-1 Tim)! '
                  : 'Sai rồi (-1 Tim)! '}
              <strong className="font-hanzi text-sm">{r.char}</strong> · {r.hanViet} ({r.pinyin}) ={' '}
              {r.meaning}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
