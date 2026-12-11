import React, { useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { RADICALS_25 } from '../data/radicals';
import { PlayerProfile } from '../types/game';
import {
  countMasteredRadicals,
  getMasteryLevel,
  getMostMissedRadicals,
  MasteryLevel,
} from '../utils/storage';

interface RadicalCodexProps {
  profile: PlayerProfile | null;
  onOpenAuth: () => void;
  onOpenFlashcard?: (deck: 'all' | 'weak') => void;
}

type FilterMode = 'all' | 'missed' | MasteryLevel;

export const RadicalCodex: React.FC<RadicalCodexProps> = ({
  profile,
  onOpenAuth,
  onOpenFlashcard,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  const masteredCount = countMasteredRadicals(profile);
  const missedStats = useMemo(() => getMostMissedRadicals(profile), [profile]);

  const filteredRadicals = useMemo(() => {
    if (filter === 'all') return RADICALS_25;
    if (filter === 'missed') {
      return missedStats.map((s) => s.radical);
    }
    return RADICALS_25.filter((r) => {
      const lvl = getMasteryLevel(profile?.radicalProgress[r.id]);
      return lvl === filter;
    });
  }, [filter, profile, missedStats]);

  return (
    <div className="space-y-4">
      <div className="pixel-panel rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div>
            <h2 className="font-arcade font-bold text-base text-[#2C1E26]">
              Sổ tay 25 Bộ thủ cá nhân
            </h2>
            <span className="text-xs font-bold tabular-nums text-[#543847]">
              {profile ? `${masteredCount}/25 thành thạo` : 'Chưa đăng nhập'}
            </span>
          </div>
          {onOpenFlashcard && (
            <button
              type="button"
              onClick={() => onOpenFlashcard(missedStats.length > 0 ? 'weak' : 'all')}
              className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FCE31D] text-[#2C1E26] text-xs font-arcade font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ôn Flashcard
            </button>
          )}
        </div>

        <div className="w-full h-3 bg-[#DED895] border-2 border-[#3B2322] rounded-sm overflow-hidden mb-3">
          <div
            className="h-full bg-[#73BF2E] transition-all duration-300"
            style={{ width: `${Math.round((masteredCount / 25) * 100)}%` }}
          />
        </div>

        {!profile && (
          <div className="bg-[#FEF3C7] border-2 border-[#D97706] rounded-lg p-3 mb-3 flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#78350F]">
              Đăng nhập Họ và tên để lưu tiến độ học và thống kê các bộ thủ hay sai của riêng bạn.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#2C1E26] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đăng nhập
            </button>
          </div>
        )}

        {/* Missed Radicals Summary Card */}
        {profile && missedStats.length > 0 && (
          <div className="bg-[#FEE2E2] border-2 border-[#B91C1C] rounded-lg p-3 mb-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-arcade font-bold text-[#7F1D1D] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Thống kê từ hay sai ({missedStats.length} bộ)</span>
              </p>
              <button
                type="button"
                onClick={() => setFilter('missed')}
                className="text-xs font-bold underline text-[#991B1B] cursor-pointer"
              >
                Xem tất cả
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
              {missedStats.slice(0, 3).map((item) => (
                <div
                  key={item.radical.id}
                  className="bg-[#FFFDF2] border border-[#B91C1C]/40 rounded px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-hanzi text-lg font-bold text-[#2C1E26]">
                      {item.radical.char}
                    </span>
                    <span className="truncate font-semibold text-[#2C1E26]">
                      {item.radical.hanViet} = {item.radical.meaning}
                    </span>
                  </div>
                  <span className="font-bold text-[#B91C1C] tabular-nums shrink-0">
                    Sai {item.wrongCount} lần
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter Tabs */}
        <div className="grid grid-cols-5 gap-1 p-1 bg-[#DED895] border-2 border-[#3B2322] rounded-lg">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'missed', label: `Hay sai` },
              { id: 'new', label: 'Mới' },
              { id: 'learning', label: 'Đang ôn' },
              { id: 'mastered', label: 'Thuộc' },
            ] as { id: FilterMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] px-1.5 py-1.5 rounded text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#3B2322] text-[#FAF4D3]'
                  : 'text-[#543847] hover:bg-[#FAF4D3]/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredRadicals.length === 0 ? (
        <div className="pixel-panel rounded-xl p-6 text-center text-sm text-[#6E4939]">
          {filter === 'missed'
            ? 'Tuyệt vời! Bạn chưa trả lời sai bộ thủ nào.'
            : 'Không có bộ thủ nào trong mục này. Hãy chơi thêm một ván để cập nhật tiến độ!'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
          {filteredRadicals.map((r) => {
            const prog = profile?.radicalProgress[r.id];
            const lvl = getMasteryLevel(prog);
            const wrongCount = prog ? Math.max(0, prog.attempts - prog.correct) : 0;
            const acc =
              prog && prog.attempts > 0
                ? Math.round((prog.correct / prog.attempts) * 100)
                : null;

            const statusLabel =
              lvl === 'mastered'
                ? 'Thành thạo'
                : lvl === 'learning'
                  ? 'Đang học'
                  : 'Chưa học';
            const statusColor =
              lvl === 'mastered'
                ? 'text-[#15803D]'
                : lvl === 'learning'
                  ? 'text-[#B45309]'
                  : 'text-[#6E4939]';

            return (
              <div
                key={r.id}
                className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-xl p-3 flex items-center gap-3"
              >
                <div className="w-12 h-12 shrink-0 flex items-center justify-center rounded-lg bg-[#DED895] border-2 border-[#3B2322] font-hanzi text-3xl font-bold text-[#2C1E26]">
                  {r.char}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-arcade font-bold text-sm text-[#2C1E26] truncate">
                      {r.id}. {r.hanViet} ({r.pinyin}) {r.variant ? `· ${r.variant}` : ''}
                    </p>
                    <span className={`text-xs font-bold shrink-0 ${statusColor}`}>
                      {statusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#4A372F] mt-0.5 leading-snug">
                    Nghĩa: <span className="font-semibold">{r.meaning}</span>
                  </p>
                  <p className="text-xs text-[#7D6C5A] tabular-nums mt-1">
                    {r.strokes} nét
                    {prog ? (
                      <>
                        {' · '}Đúng {prog.correct}/{prog.attempts} ({acc}%)
                        {wrongCount > 0 ? (
                          <span className="text-[#B91C1C] font-bold">
                            {' · '}Sai {wrongCount} lần
                          </span>
                        ) : null}
                      </>
                    ) : (
                      ' · Chưa gặp trong game'
                    )}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
