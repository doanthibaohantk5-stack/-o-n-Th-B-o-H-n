import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, RotateCw, Shuffle, X } from 'lucide-react';
import { RADICALS_25 } from '../data/radicals';
import { PlayerProfile, Radical } from '../types/game';
import { soundFX } from '../utils/sound';
import { getMasteryLevel, getMostMissedRadicals } from '../utils/storage';

interface FlashcardReviewProps {
  profile: PlayerProfile | null;
  initialDeck?: 'all' | 'weak';
  onClose?: () => void;
}

function shuffleList<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const FlashcardReview: React.FC<FlashcardReviewProps> = ({
  profile,
  initialDeck = 'all',
  onClose,
}) => {
  const [deckType, setDeckType] = useState<'all' | 'weak'>(initialDeck);
  const [shuffledOrder, setShuffledOrder] = useState<number[] | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [rememberedIds, setRememberedIds] = useState<number[]>([]);
  const [needReviewIds, setNeedReviewIds] = useState<number[]>([]);

  const weakRadicals = useMemo(() => {
    const missedIds = new Set(getMostMissedRadicals(profile).map((m) => m.radical.id));
    return RADICALS_25.filter((r) => {
      if (missedIds.has(r.id)) return true;
      const lvl = getMasteryLevel(profile?.radicalProgress[r.id]);
      return lvl !== 'mastered';
    });
  }, [profile]);

  const activeDeck: Radical[] = useMemo(() => {
    const base =
      deckType === 'weak' && weakRadicals.length > 0 ? weakRadicals : RADICALS_25;
    if (!shuffledOrder) return base;
    const map = new Map(base.map((r) => [r.id, r]));
    const ordered = shuffledOrder.map((id) => map.get(id)).filter((r): r is Radical => Boolean(r));
    return ordered.length > 0 ? ordered : base;
  }, [deckType, weakRadicals, shuffledOrder]);

  const safeIndex = Math.min(cardIndex, Math.max(0, activeDeck.length - 1));
  const current = activeDeck[safeIndex];
  const progress = current ? profile?.radicalProgress[current.id] : undefined;
  const wrongCount = progress ? Math.max(0, progress.attempts - progress.correct) : 0;

  const switchDeck = (next: 'all' | 'weak') => {
    soundFX.playClick();
    setDeckType(next);
    setShuffledOrder(null);
    setCardIndex(0);
    setFlipped(false);
  };

  const handleShuffle = () => {
    soundFX.playClick();
    const base =
      deckType === 'weak' && weakRadicals.length > 0 ? weakRadicals : RADICALS_25;
    setShuffledOrder(shuffleList(base).map((r) => r.id));
    setCardIndex(0);
    setFlipped(false);
  };

  const goPrev = () => {
    soundFX.playClick();
    setFlipped(false);
    setCardIndex((i) => (i - 1 + activeDeck.length) % activeDeck.length);
  };

  const goNext = () => {
    soundFX.playClick();
    setFlipped(false);
    setCardIndex((i) => (i + 1) % activeDeck.length);
  };

  const markCard = (remembered: boolean) => {
    if (!current) return;
    if (remembered) {
      soundFX.playCorrect();
      setRememberedIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]));
      setNeedReviewIds((prev) => prev.filter((id) => id !== current.id));
    } else {
      soundFX.playWrong();
      setNeedReviewIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]));
      setRememberedIds((prev) => prev.filter((id) => id !== current.id));
    }
    setFlipped(false);
    setCardIndex((i) => (i + 1) % activeDeck.length);
  };

  return (
    <div className="pixel-panel rounded-xl p-4 text-[#2C1E26] space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-arcade font-bold text-base text-[#2C1E26]">
            Flashcard Ôn tập Bộ thủ
          </h2>
          <p className="text-xs text-[#6E4939] tabular-nums">
            Chạm vào thẻ để lật xem Hán-Việt & nghĩa · Đã nhớ {rememberedIds.length}/{activeDeck.length}
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border-2 border-[#3B2322] bg-[#FFFDF2] hover:bg-[#FEF3C7] cursor-pointer"
            aria-label="Đóng Flashcard"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Deck Switcher & Shuffle */}
      <div className="flex items-center gap-2">
        <div className="flex-1 grid grid-cols-2 gap-1 p-1 bg-[#DED895] border-2 border-[#3B2322] rounded-lg">
          <button
            type="button"
            onClick={() => switchDeck('all')}
            className={`min-h-[38px] px-2 py-1 rounded text-xs font-bold whitespace-nowrap cursor-pointer ${
              deckType === 'all'
                ? 'bg-[#3B2322] text-[#FAF4D3]'
                : 'text-[#543847] hover:bg-[#FAF4D3]/60'
            }`}
          >
            Tất cả (25)
          </button>
          <button
            type="button"
            onClick={() => switchDeck('weak')}
            className={`min-h-[38px] px-2 py-1 rounded text-xs font-bold whitespace-nowrap cursor-pointer ${
              deckType === 'weak'
                ? 'bg-[#3B2322] text-[#FAF4D3]'
                : 'text-[#543847] hover:bg-[#FAF4D3]/60'
            }`}
          >
            Cần ôn ({weakRadicals.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleShuffle}
          className="pixel-btn min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFDF2] hover:bg-[#FEF3C7] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
          aria-label="Xáo trộn thẻ"
        >
          <Shuffle className="w-4 h-4" />
          <span>Trộn</span>
        </button>
      </div>

      {/* Main Flippable Card */}
      {current && (
        <button
          type="button"
          onClick={() => {
            soundFX.playClick();
            setFlipped((f) => !f);
          }}
          className="w-full min-h-[220px] bg-[#FFFDF2] border-3 border-[#3B2322] rounded-xl p-5 flex flex-col items-center justify-between text-center shadow-[0_4px_0_0_#261615] active:translate-y-0.5 transition-transform cursor-pointer select-none"
          aria-label={flipped ? 'Nhấn để quay lại mặt trước' : 'Nhấn để lật xem đáp án'}
        >
          <div className="w-full flex items-center justify-between text-xs font-bold text-[#6E4939] tabular-nums">
            <span>
              Bộ #{current.id} · {current.strokes} nét
            </span>
            <span>
              Thẻ {safeIndex + 1}/{activeDeck.length}
            </span>
          </div>

          {!flipped ? (
            <div className="my-4 space-y-2">
              <div className="w-24 h-24 mx-auto flex items-center justify-center rounded-xl bg-[#DED895] border-3 border-[#3B2322] font-hanzi text-6xl font-bold text-[#2C1E26]">
                {current.char}
              </div>
              {current.variant && (
                <p className="text-xs font-semibold text-[#6E4939]">
                  Biến thể: <span className="font-hanzi text-base">{current.variant}</span>
                </p>
              )}
              {wrongCount > 0 && (
                <p className="text-xs font-bold text-[#B91C1C]">
                  Bạn từng sai bộ này {wrongCount} lần
                </p>
              )}
            </div>
          ) : (
            <div className="my-3 space-y-2 w-full">
              <div className="flex items-center justify-center gap-3">
                <span className="font-hanzi text-4xl font-bold text-[#2C1E26]">
                  {current.char}
                </span>
                <div className="text-left">
                  <p className="font-arcade font-bold text-xl text-[#2C1E26]">
                    {current.hanViet}
                  </p>
                  <p className="text-xs font-semibold text-[#6E4939]">
                    Pinyin: {current.pinyin}
                    {current.variant ? ` · Biến thể: ${current.variant}` : ''}
                  </p>
                </div>
              </div>

              <div className="bg-[#DCFCE7] border-2 border-[#15803D] rounded-lg px-3 py-2.5">
                <p className="text-[11px] font-bold text-[#166534]">NGHĨA TIẾNG VIỆT</p>
                <p className="font-arcade font-bold text-base text-[#14532D] mt-0.5">
                  {current.meaning}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-xs font-bold text-[#543847]">
            <RotateCw className="w-3.5 h-3.5" />
            <span>{flipped ? 'Chạm để úp thẻ' : 'Chạm để lật xem nghĩa'}</span>
          </div>
        </button>
      )}

      {/* Self-Assessment & Navigation Controls */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={goPrev}
          className="pixel-btn min-h-[46px] rounded-lg bg-[#FFFDF2] hover:bg-[#FEF3C7] flex items-center justify-center cursor-pointer"
          aria-label="Thẻ trước"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => markCard(false)}
          className="pixel-btn min-h-[46px] px-2 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] font-arcade font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
        >
          <span>Chưa nhớ</span>
        </button>

        <button
          type="button"
          onClick={() => markCard(true)}
          className="pixel-btn min-h-[46px] px-2 rounded-lg bg-[#73BF2E] hover:bg-[#65AB26] text-white font-arcade font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>Đã nhớ</span>
        </button>

        <button
          type="button"
          onClick={goNext}
          className="pixel-btn min-h-[46px] rounded-lg bg-[#FFFDF2] hover:bg-[#FEF3C7] flex items-center justify-center cursor-pointer"
          aria-label="Thẻ tiếp theo"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {needReviewIds.length > 0 && (
        <p className="text-xs text-[#991B1B] font-semibold text-center tabular-nums">
          Đang đánh dấu {needReviewIds.length} thẻ chưa nhớ trong phiên ôn này.
        </p>
      )}
    </div>
  );
};
