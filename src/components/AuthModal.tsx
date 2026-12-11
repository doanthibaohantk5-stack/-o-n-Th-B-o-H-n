import React, { useState } from 'react';
import { LogOut, UserCheck, X } from 'lucide-react';
import { PlayerProfile } from '../types/game';
import {
  countMasteredRadicals,
  loadProfiles,
  loginPlayerWithServer,
  logoutPlayer,
  quickSwitchPlayer,
} from '../utils/storage';
import { soundFX } from '../utils/sound';

interface AuthModalProps {
  activePlayer: PlayerProfile | null;
  onAuthChange: (player: PlayerProfile | null) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  activePlayer,
  onAuthChange,
  onClose,
}) => {
  const [fullName, setFullName] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const savedProfiles = Object.values(loadProfiles()).sort(
    (a, b) => b.lastLoginAt - a.lastLoginAt
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    soundFX.playClick();
    setSubmitting(true);
    setError(null);

    const res = await loginPlayerWithServer(fullName, pin);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    onAuthChange(res.profile);
    onClose();
  };

  const handleQuickSwitch = async (profile: PlayerProfile) => {
    soundFX.playClick();
    if (profile.pin) {
      setFullName(profile.username);
      setError(`Hồ sơ "${profile.username}" có mã PIN bảo vệ. Vui lòng nhập 4 số PIN.`);
      return;
    }
    const switched = quickSwitchPlayer(profile.id);
    if (switched) {
      await loginPlayerWithServer(switched.username);
      onAuthChange(switched);
      onClose();
    }
  };

  const handleLogout = () => {
    soundFX.playClick();
    logoutPlayer();
    onAuthChange(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Đăng nhập họ và tên người chơi"
    >
      <div className="pixel-panel w-full max-w-md rounded-xl p-5 text-[#2C1E26] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-arcade font-bold text-lg text-[#2C1E26]">
            Đăng nhập Họ và tên
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border-2 border-[#3B2322] bg-[#FFFDF2] hover:bg-[#FEF3C7] cursor-pointer"
            aria-label="Đóng cửa sổ đăng nhập"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {activePlayer && (
          <div className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-3.5 mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#6E4939]">Đang đăng nhập</p>
              <p className="font-arcade font-bold text-base truncate">
                {activePlayer.username}
              </p>
              <p className="text-xs text-[#6E4939] tabular-nums mt-0.5">
                Cao nhất: {activePlayer.bestScore}đ · {countMasteredRadicals(activePlayer)}/25 bộ thủ
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="pixel-btn min-h-[44px] px-3.5 py-2 rounded-lg bg-[#FEE2E2] text-[#991B1B] text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="player-fullname"
              className="block text-xs font-bold text-[#543847] mb-1"
            >
              Họ và tên của bạn (bắt buộc để chơi & xếp hạng)
            </label>
            <input
              id="player-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Minh Anh"
              maxLength={40}
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFDF2] border-2 border-[#3B2322] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
            />
          </div>

          <div>
            <label
              htmlFor="player-pin"
              className="block text-xs font-bold text-[#543847] mb-1"
            >
              Mã PIN 4 số (tuỳ chọn)
            </label>
            <input
              id="player-pin"
              type="password"
              inputMode="numeric"
              pattern="\d{0,4}"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Để trống nếu không đặt PIN"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFDF2] border-2 border-[#3B2322] text-sm font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
            />
          </div>

          {error && (
            <p className="text-xs font-semibold text-[#B91C1C] bg-[#FEE2E2] border-2 border-[#B91C1C] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="pixel-btn w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-[#73BF2E] hover:bg-[#65AB26] text-white font-arcade font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <UserCheck className="w-4 h-4" />
            <span>{submitting ? 'Đang đăng nhập...' : 'Xác nhận Họ và tên'}</span>
          </button>
        </form>

        {savedProfiles.length > 0 && (
          <div className="mt-5 pt-4 border-t-2 border-[#DED895]">
            <p className="text-xs font-bold text-[#543847] mb-2">
              Hồ sơ đã đăng nhập trên thiết bị này ({savedProfiles.length})
            </p>
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {savedProfiles.map((p) => {
                const isCurrent = activePlayer?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleQuickSwitch(p)}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-lg border-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#DCFCE7] border-[#15803D]'
                        : 'bg-[#FFFDF2] border-[#C8BE7A] hover:border-[#3B2322]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-arcade font-bold text-sm block truncate">
                        {p.username}
                        {p.pin ? ' (PIN)' : ''}
                      </span>
                      <span className="text-xs text-[#6E4939] tabular-nums">
                        Cao nhất: {p.bestScore}đ · {p.totalGames} lượt chơi
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#543847] shrink-0">
                      {isCurrent ? 'Đang chọn' : 'Chọn'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
