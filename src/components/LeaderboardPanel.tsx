import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trophy, UserPlus } from 'lucide-react';
import { LeaderboardEntry, PlayerProfile } from '../types/game';
import { fetchSharedLeaderboard, getLoggedInLeaderboard } from '../utils/storage';
import { soundFX } from '../utils/sound';

interface LeaderboardPanelProps {
  activePlayer: PlayerProfile | null;
  refreshKey?: number;
  onOpenAuth: () => void;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  activePlayer,
  refreshKey = 0,
  onOpenAuth,
}) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>(() => getLoggedInLeaderboard());
  const [loading, setLoading] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    const list = await fetchSharedLeaderboard();
    setEntries(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard, refreshKey, activePlayer?.id, activePlayer?.totalGames, activePlayer?.bestScore]);

  return (
    <div className="pixel-panel rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-arcade font-bold text-base text-[#2C1E26] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#D97706]" />
            <span>Bảng xếp hạng tất cả người chơi ({entries.length})</span>
          </h2>
          <p className="text-xs text-[#6E4939] mt-0.5">
            Hiển thị toàn bộ những người từng đăng nhập và cập nhật điểm sau mỗi lượt chơi lại.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFX.playClick();
              loadLeaderboard();
            }}
            disabled={loading}
            className="pixel-btn min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-lg bg-[#FFFDF2] text-[#2C1E26] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
            aria-label="Làm mới bảng xếp hạng"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#F59E0B] text-[#2C1E26] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{activePlayer ? 'Đổi người' : 'Đăng nhập'}</span>
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#543847]">
            Chưa có người chơi nào trên bảng xếp hạng.
          </p>
          <p className="text-xs text-[#6E4939]">
            Đăng nhập Họ và tên của bạn để ghi tên lên bảng vàng chung!
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="pixel-btn min-h-[44px] px-4 py-2 rounded-lg bg-[#73BF2E] text-white font-arcade font-bold text-xs cursor-pointer"
          >
            Đăng nhập Họ và tên
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, index) => {
            const isSelf =
              activePlayer &&
              (activePlayer.id === entry.playerId ||
                activePlayer.username.trim().toLowerCase() ===
                  entry.username.trim().toLowerCase());
            const rankNum = index + 1;
            const rankColor =
              rankNum === 1
                ? 'bg-[#F59E0B] text-[#2C1E26]'
                : rankNum === 2
                  ? 'bg-[#CBD5E1] text-[#1E293B]'
                  : rankNum === 3
                    ? 'bg-[#D97706] text-white'
                    : 'bg-[#DED895] text-[#543847]';

            return (
              <div
                key={`${entry.playerId}_${entry.username}`}
                className={`rounded-lg border-2 p-3 flex items-center justify-between gap-3 ${
                  isSelf
                    ? 'bg-[#DCFCE7] border-[#15803D]'
                    : 'bg-[#FFFDF2] border-[#3B2322]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 shrink-0 flex items-center justify-center rounded border-2 border-[#3B2322] font-pixel text-sm font-bold tabular-nums ${rankColor}`}
                  >
                    {rankNum}
                  </span>
                  <div className="min-w-0">
                    <p className="font-arcade font-bold text-sm text-[#2C1E26] truncate">
                      {entry.username}
                      {isSelf ? ' (Bạn)' : ''}
                    </p>
                    <p className="text-xs text-[#6E4939] tabular-nums">
                      {entry.totalGames > 0
                        ? `Đúng ${entry.accuracy}% · ${entry.masteredCount}/25 bộ · Gần nhất: ${entry.lastScore}đ`
                        : 'Đã đăng nhập · Chưa hoàn thành lượt nào'}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-pixel text-lg font-bold text-[#2C1E26] tabular-nums leading-none">
                    {entry.bestScore}
                  </p>
                  <p className="text-[11px] text-[#6E4939] tabular-nums mt-0.5">
                    {entry.totalGames} lượt chơi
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
