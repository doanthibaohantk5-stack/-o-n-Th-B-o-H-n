import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { RADICALS_25 } from '../data/radicals';
import { soundFX } from '../utils/sound';

interface AdminStatus {
  configured: boolean;
  viaEnv: boolean;
}

interface AdminPlayerRow {
  id: string;
  username: string;
  hasPin: boolean;
  createdAt: number;
  lastLoginAt: number;
  loginCount: number;
  bestScore: number;
  lastScore: number;
  totalGames: number;
  totalQuestions: number;
  totalCorrect: number;
  masteredCount: number;
  bestStreak: number;
}

interface AdminLoginEvent {
  id: string;
  playerId: string;
  username: string;
  isNew: boolean;
  timestamp: number;
}

interface AdminRunRecord {
  id: string;
  playerId: string;
  username: string;
  score: number;
  pipesCleared: number;
  quizCorrect: number;
  quizTotal: number;
  maxStreak: number;
  missedRadicalIds: number[];
  playedAt: number;
}

interface AdminOverviewData {
  summary: {
    totalPlayers: number;
    totalLogins: number;
    totalRuns: number;
    overallAccuracy: number;
  };
  players: AdminPlayerRow[];
  loginEvents: AdminLoginEvent[];
  runHistory: AdminRunRecord[];
  topMissedRadicals: { radicalId: number; count: number }[];
}

interface AdminDashboardModalProps {
  token: string | null;
  onTokenChange: (token: string | null) => void;
  onLeaderboardMutated: () => void;
  onClose: () => void;
}

type AdminTab = 'players' | 'logins' | 'runs' | 'missed';

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  token,
  onTokenChange,
  onLeaderboardMutated,
  onClose,
}) => {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('players');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const radicalMap = useMemo(() => new Map(RADICALS_25.map((r) => [r.id, r])), []);

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((data: AdminStatus) => setStatus(data))
      .catch(() => setStatus({ configured: true, viaEnv: false }));
  }, []);

  const fetchOverview = useCallback(
    async (bearer: string) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const resp = await fetch('/api/admin/overview', {
          headers: { Authorization: `Bearer ${bearer}` },
        });
        if (resp.status === 401) {
          onTokenChange(null);
          setAuthError('Phiên quản trị đã hết hạn. Vui lòng đăng nhập lại.');
          return;
        }
        const data = await resp.json();
        if (!resp.ok) {
          setDataError(data.error || 'Không thể tải dữ liệu quản trị.');
          return;
        }
        setOverview(data);
      } catch {
        setDataError('Lỗi kết nối máy chủ.');
      } finally {
        setLoadingData(false);
      }
    },
    [onTokenChange]
  );

  useEffect(() => {
    if (token) {
      fetchOverview(token);
    }
  }, [token, fetchOverview]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (passcode.trim().length < 4) {
      setAuthError('Mật khẩu quản trị phải có ít nhất 4 ký tự.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Mật khẩu xác nhận không khớp.');
      return;
    }

    soundFX.playClick();
    setSubmitting(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data.error || 'Không thể thiết lập mật khẩu.');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      onTokenChange(data.token);
    } catch {
      setAuthError('Lỗi kết nối máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    soundFX.playClick();
    setSubmitting(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data.error || 'Sai mật khẩu quản trị.');
        return;
      }
      setPasscode('');
      onTokenChange(data.token);
    } catch {
      setAuthError('Lỗi kết nối máy chủ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePlayer = async (playerId: string) => {
    if (!token) return;
    soundFX.playClick();
    const resp = await fetch(`/api/admin/players/${encodeURIComponent(playerId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      fetchOverview(token);
      onLeaderboardMutated();
    }
  };

  const handleDeleteRun = async (runId: string) => {
    if (!token) return;
    soundFX.playClick();
    const resp = await fetch(`/api/admin/runs/${encodeURIComponent(runId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      fetchOverview(token);
      onLeaderboardMutated();
    }
  };

  const handleResetAll = async () => {
    if (!token) return;
    soundFX.playClick();
    const resp = await fetch('/api/admin/reset', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      setConfirmReset(false);
      fetchOverview(token);
      onLeaderboardMutated();
    }
  };

  const handleExportCsv = async () => {
    if (!token) return;
    soundFX.playClick();
    const resp = await fetch('/api/admin/export.csv', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) return;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'flappy-skills-report.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const filteredPlayers = useMemo(() => {
    if (!overview) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return overview.players;
    return overview.players.filter((p) => p.username.toLowerCase().includes(q));
  }, [overview, searchQuery]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Khu vực quản trị riêng"
    >
      <div className="pixel-panel w-full max-w-3xl max-h-[92vh] rounded-xl p-4 sm:p-5 text-[#2C1E26] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b-2 border-[#DED895] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#3B2322] text-[#FCE31D] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-arcade font-bold text-base sm:text-lg truncate">
                Quản trị & Thống kê riêng
              </h2>
              <p className="text-xs text-[#6E4939] truncate">
                Chỉ dành riêng cho chủ sở hữu theo dõi đăng nhập và kết quả
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border-2 border-[#3B2322] bg-[#FFFDF2] hover:bg-[#FEF3C7] cursor-pointer shrink-0"
            aria-label="Đóng quản trị"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pt-4 space-y-4">
          {!token ? (
            /* Auth / First-Time Claim Form */
            <div className="max-w-md mx-auto bg-[#FFFDF2] border-2 border-[#3B2322] rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2.5 text-[#543847]">
                <Lock className="w-5 h-5 shrink-0" />
                <h3 className="font-arcade font-bold text-base">
                  {status && !status.configured
                    ? 'Thiết lập mật khẩu quản trị (lần đầu)'
                    : 'Xác thực chủ sở hữu'}
                </h3>
              </div>

              {status && !status.configured ? (
                <form onSubmit={handleClaim} className="space-y-3">
                  <p className="text-xs text-[#6E4939] leading-relaxed">
                    Tạo mật khẩu riêng để chỉ một mình bạn xem được lịch sử đăng nhập, kết quả chi tiết và quản lý người chơi.
                  </p>
                  <div>
                    <label
                      htmlFor="admin-claim-pass"
                      className="block text-xs font-bold text-[#543847] mb-1"
                    >
                      Mật khẩu quản trị mới (tối thiểu 4 ký tự)
                    </label>
                    <input
                      id="admin-claim-pass"
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      required
                      minLength={4}
                      placeholder="Nhập mật khẩu của riêng bạn"
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white border-2 border-[#3B2322] text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-claim-confirm"
                      className="block text-xs font-bold text-[#543847] mb-1"
                    >
                      Nhập lại mật khẩu
                    </label>
                    <input
                      id="admin-claim-confirm"
                      type="password"
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      required
                      minLength={4}
                      placeholder="Xác nhận mật khẩu"
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white border-2 border-[#3B2322] text-sm"
                    />
                  </div>
                  {authError && (
                    <p className="text-xs font-semibold text-[#B91C1C] bg-[#FEE2E2] border border-[#B91C1C] rounded px-3 py-2">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="pixel-btn w-full min-h-[46px] rounded-lg bg-[#73BF2E] text-white font-arcade font-bold text-sm cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Đang lưu...' : 'Lưu mật khẩu & Mở quản trị'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-3">
                  <p className="text-xs text-[#6E4939]">
                    Nhập mật khẩu quản trị của bạn để mở bảng theo dõi chi tiết.
                  </p>
                  <div>
                    <label
                      htmlFor="admin-login-pass"
                      className="block text-xs font-bold text-[#543847] mb-1"
                    >
                      Mật khẩu quản trị
                    </label>
                    <input
                      id="admin-login-pass"
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      required
                      placeholder="Nhập mật khẩu"
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-white border-2 border-[#3B2322] text-sm"
                    />
                  </div>
                  {authError && (
                    <p className="text-xs font-semibold text-[#B91C1C] bg-[#FEE2E2] border border-[#B91C1C] rounded px-3 py-2">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="pixel-btn w-full min-h-[46px] rounded-lg bg-[#E86101] text-white font-arcade font-bold text-sm cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Đang kiểm tra...' : 'Mở bảng quản trị'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            /* Authenticated Admin Dashboard */
            <>
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchOverview(token)}
                    disabled={loadingData}
                    className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FFFDF2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#73BF2E] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Xuất CSV</span>
                  </button>

                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa toàn bộ</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleResetAll}
                        className="pixel-btn min-h-[40px] px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                      >
                        Xác nhận xóa hết
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg border-2 border-[#3B2322] bg-[#FFFDF2] text-xs font-bold cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFX.playClick();
                    onTokenChange(null);
                    setOverview(null);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border-2 border-[#3B2322] bg-[#DED895] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Khóa quản trị</span>
                </button>
              </div>

              {dataError && (
                <p className="text-xs font-semibold text-[#B91C1C] bg-[#FEE2E2] border-2 border-[#B91C1C] rounded-lg p-3">
                  {dataError}
                </p>
              )}

              {/* Summary KPIs */}
              {overview && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums text-center">
                    <div className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-2.5">
                      <p className="text-[11px] font-bold text-[#6E4939]">Tổng người chơi</p>
                      <p className="font-pixel text-2xl font-bold text-[#2C1E26]">
                        {overview.summary.totalPlayers}
                      </p>
                    </div>
                    <div className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-2.5">
                      <p className="text-[11px] font-bold text-[#6E4939]">Tổng lượt đăng nhập</p>
                      <p className="font-pixel text-2xl font-bold text-[#0369A1]">
                        {overview.summary.totalLogins}
                      </p>
                    </div>
                    <div className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-2.5">
                      <p className="text-[11px] font-bold text-[#6E4939]">Tổng lượt chơi</p>
                      <p className="font-pixel text-2xl font-bold text-[#15803D]">
                        {overview.summary.totalRuns}
                      </p>
                    </div>
                    <div className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-2.5">
                      <p className="text-[11px] font-bold text-[#6E4939]">Tỷ lệ đúng chung</p>
                      <p className="font-pixel text-2xl font-bold text-[#D97706]">
                        {overview.summary.overallAccuracy}%
                      </p>
                    </div>
                  </div>

                  {/* Admin Sub-tabs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#DED895] border-2 border-[#3B2322] rounded-lg">
                    {(
                      [
                        { id: 'players', label: `Người chơi (${overview.players.length})` },
                        { id: 'logins', label: `Đăng nhập (${overview.loginEvents.length})` },
                        { id: 'runs', label: `Kết quả (${overview.runHistory.length})` },
                        { id: 'missed', label: 'Từ hay sai' },
                      ] as { id: AdminTab; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`min-h-[40px] px-2 py-1.5 rounded text-xs font-bold whitespace-nowrap cursor-pointer ${
                          activeTab === t.id
                            ? 'bg-[#3B2322] text-[#FAF4D3]'
                            : 'text-[#543847] hover:bg-[#FAF4D3]/60'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Tab 1: Players */}
                  {activeTab === 'players' && (
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#6E4939] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Tìm theo họ và tên người chơi..."
                          className="w-full min-h-[42px] pl-9 pr-3 py-1.5 rounded-lg bg-[#FFFDF2] border-2 border-[#3B2322] text-xs font-medium"
                        />
                      </div>

                      {filteredPlayers.length === 0 ? (
                        <p className="text-xs text-[#6E4939] text-center py-6 bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg">
                          Chưa có người chơi nào khớp tìm kiếm.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {filteredPlayers.map((p) => {
                            const acc =
                              p.totalQuestions > 0
                                ? Math.round((p.totalCorrect / p.totalQuestions) * 100)
                                : 0;
                            return (
                              <div
                                key={p.id}
                                className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="font-arcade font-bold text-sm truncate">
                                    {p.username} {p.hasPin ? '(Có PIN)' : ''}
                                  </p>
                                  <p className="text-xs text-[#6E4939] tabular-nums mt-0.5">
                                    Đăng nhập {p.loginCount} lần · Chơi {p.totalGames} ván · Đúng{' '}
                                    {acc}% · Thuộc {p.masteredCount}/25 bộ
                                  </p>
                                  <p className="text-[11px] text-[#7D6C5A] mt-0.5">
                                    Lần cuối: {formatTime(p.lastLoginAt)}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="text-right tabular-nums">
                                    <p className="font-pixel text-base font-bold text-[#15803D]">
                                      {p.bestScore}đ
                                    </p>
                                    <p className="text-[11px] text-[#6E4939]">
                                      Gần nhất: {p.lastScore}đ
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePlayer(p.id)}
                                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border-2 border-[#B91C1C] bg-[#FEE2E2] text-[#991B1B] cursor-pointer"
                                    aria-label={`Xóa người chơi ${p.username}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 2: Login Events */}
                  {activeTab === 'logins' && (
                    <div className="space-y-2">
                      {overview.loginEvents.length === 0 ? (
                        <p className="text-xs text-[#6E4939] text-center py-6 bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg">
                          Chưa có lịch sử đăng nhập nào được ghi nhận.
                        </p>
                      ) : (
                        overview.loginEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-arcade font-bold text-[#2C1E26]">
                                {ev.username}
                              </span>
                              <span className="text-[#6E4939] ml-2">
                                {ev.isNew ? '· Đăng ký lần đầu' : '· Đăng nhập lại'}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#6E4939] tabular-nums shrink-0">
                              {formatTime(ev.timestamp)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Tab 3: Run History */}
                  {activeTab === 'runs' && (
                    <div className="space-y-2">
                      {overview.runHistory.length === 0 ? (
                        <p className="text-xs text-[#6E4939] text-center py-6 bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg">
                          Chưa có lượt chơi nào hoàn thành.
                        </p>
                      ) : (
                        overview.runHistory.map((run) => (
                          <div
                            key={run.id}
                            className="bg-[#FFFDF2] border-2 border-[#3B2322] rounded-lg p-3 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-arcade font-bold text-sm text-[#2C1E26] truncate">
                                  {run.username}
                                </span>
                                <span className="font-pixel text-sm font-bold text-[#15803D] tabular-nums">
                                  {run.score} điểm
                                </span>
                              </div>
                              <p className="text-[#6E4939] tabular-nums mt-0.5">
                                Vượt {run.pipesCleared} ống · Đúng {run.quizCorrect}/{run.quizTotal} câu · Chuỗi {run.maxStreak}
                              </p>
                              {run.missedRadicalIds.length > 0 && (
                                <p className="text-[#B91C1C] mt-0.5">
                                  Sai bộ:{' '}
                                  {run.missedRadicalIds
                                    .map((id) => {
                                      const r = radicalMap.get(id);
                                      return r ? `${r.char} (${r.hanViet})` : `#${id}`;
                                    })
                                    .join(', ')}
                                </p>
                              )}
                              <p className="text-[11px] text-[#7D6C5A] mt-0.5">
                                {formatTime(run.playedAt)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteRun(run.id)}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border-2 border-[#B91C1C] bg-[#FEE2E2] text-[#991B1B] shrink-0 cursor-pointer"
                              aria-label="Xóa kết quả lượt chơi"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Tab 4: Global Missed Radicals */}
                  {activeTab === 'missed' && (
                    <div className="space-y-2">
                      {overview.topMissedRadicals.length === 0 ? (
                        <p className="text-xs text-[#6E4939] text-center py-6 bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg">
                          Chưa có dữ liệu bộ thủ bị sai.
                        </p>
                      ) : (
                        overview.topMissedRadicals.map((item) => {
                          const r = radicalMap.get(item.radicalId);
                          if (!r) return null;
                          return (
                            <div
                              key={item.radicalId}
                              className="bg-[#FFFDF2] border-2 border-[#B91C1C]/60 rounded-lg p-2.5 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-9 h-9 flex items-center justify-center rounded bg-[#DED895] border-2 border-[#3B2322] font-hanzi text-2xl font-bold shrink-0">
                                  {r.char}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-arcade font-bold text-sm truncate">
                                    {r.id}. {r.hanViet} ({r.pinyin})
                                  </p>
                                  <p className="text-[#4A372F] truncate">{r.meaning}</p>
                                </div>
                              </div>
                              <span className="font-bold text-[#B91C1C] flex items-center gap-1 tabular-nums shrink-0">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Sai {item.count} lần</span>
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
