import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Database,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ScrollText,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { AdminOverview, AuthStatus } from '../../types.ts';
import { api, setSessionToken } from '../../lib/api.ts';
import { CmsLogin } from './CmsLogin.tsx';
import { CmsOverview } from './CmsOverview.tsx';
import { CmsArticles } from './CmsArticles.tsx';
import { CmsEvents } from './CmsEvents.tsx';
import { CmsMedia } from './CmsMedia.tsx';
import { CmsMessages } from './CmsMessages.tsx';
import { CmsBuddhists } from './CmsBuddhists.tsx';
import { CmsPrayers } from './CmsPrayers.tsx';
import { CmsSettings } from './CmsSettings.tsx';
import { CmsDatabase } from './CmsDatabase.tsx';

type CmsTab =
  | 'overview'
  | 'articles'
  | 'events'
  | 'buddhists'
  | 'prayers'
  | 'media'
  | 'messages'
  | 'settings'
  | 'database';

interface CmsAppProps {
  templeName: string;
  onBackToSite: () => void;
  onPublicDataChanged: () => Promise<void>;
}

const NAV_ITEMS: Array<{ id: CmsTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'prayers', label: 'Cầu an / Cầu siêu', icon: ScrollText },
  { id: 'buddhists', label: 'Phật tử & Quy y', icon: Users },
  { id: 'articles', label: 'Bài viết & Pháp thoại', icon: FileText },
  { id: 'events', label: 'Lịch Phật sự', icon: CalendarDays },
  { id: 'media', label: 'Thư viện hình ảnh', icon: ImageIcon },
  { id: 'messages', label: 'Hộp thư & Đăng ký', icon: Mail },
  { id: 'settings', label: 'Cài đặt chùa', icon: Settings },
  { id: 'database', label: 'CSDL & CloudPanel', icon: Database },
];

export function CmsApp({ templeName, onBackToSite, onPublicDataChanged }: CmsAppProps) {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [activeTab, setActiveTab] = useState<CmsTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    const data = await api.getOverview();
    setOverview(data);
  }, []);

  const checkAuthAndLoad = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
      if (status.authenticated) {
        await loadOverview();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kiểm tra trạng thái quản trị.');
    } finally {
      setLoading(false);
    }
  }, [loadOverview]);

  useEffect(() => {
    void checkAuthAndLoad();
  }, [checkAuthAndLoad]);

  async function handleRefresh() {
    await Promise.all([loadOverview(), onPublicDataChanged()]);
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setSessionToken(null);
    setOverview(null);
    const status = await api.getAuthStatus();
    setAuthStatus(status);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center text-sm text-[#57534E]">
        Đang tải hệ thống quản trị...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex flex-col items-center justify-center px-6 text-center gap-4">
        <p className="text-sm text-[#A12C24]">{error}</p>
        <button
          type="button"
          onClick={() => void checkAuthAndLoad()}
          className="px-4 py-2 text-xs font-medium text-white bg-[#8C4A1D] rounded-md cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (!authStatus || !overview) {
    return (
      <CmsLogin
        templeName={templeName}
        authStatus={authStatus ?? { needsSetup: false, authMode: 'claimed', authenticated: false }}
        onSuccess={() => void checkAuthAndLoad()}
        onBackToSite={onBackToSite}
      />
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1E1B18] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#FAF8F4] border-r border-[#E4DDD2]">
        <div className="h-16 px-6 flex items-center border-b border-[#E4DDD2]">
          <span className="font-serif text-lg font-semibold text-[#1E1B18] truncate">
            {overview.settings.templeName}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Menu quản trị">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#8C4A1D] text-white'
                    : 'text-[#57534E] hover:bg-[#EFEAE2] hover:text-[#1E1B18]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {item.id === 'prayers' && overview.status.counts.pendingPrayerEdits > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-white/90' : 'text-[#8C4A1D]'
                    }`}
                  >
                    ({overview.status.counts.pendingPrayerEdits})
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E4DDD2] space-y-1">
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm text-[#57534E] hover:bg-[#EFEAE2] hover:text-[#1E1B18] rounded-md transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Xem trang web</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm text-[#57534E] hover:bg-[#A12C24]/10 hover:text-[#A12C24] rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#1E1B18]/40"
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-64 bg-[#FAF8F4] h-full flex flex-col border-r border-[#E4DDD2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E4DDD2]">
              <span className="font-serif text-lg font-semibold truncate">
                {overview.settings.templeName}
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="w-9 h-9 inline-flex items-center justify-center rounded-md hover:bg-[#EFEAE2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-md ${
                      active ? 'bg-[#8C4A1D] text-white' : 'text-[#57534E] hover:bg-[#EFEAE2]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.id === 'prayers' && overview.status.counts.pendingPrayerEdits > 0 && (
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          active ? 'text-white/90' : 'text-[#8C4A1D]'
                        }`}
                      >
                        ({overview.status.counts.pendingPrayerEdits})
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#E4DDD2] space-y-1">
              <button
                type="button"
                onClick={onBackToSite}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm text-[#57534E] hover:bg-[#EFEAE2] rounded-md"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Xem trang web</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm text-[#A12C24] hover:bg-[#A12C24]/10 rounded-md"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E4DDD2] px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-[#1E1B18] hover:bg-[#F3EFE8] rounded-md"
              aria-label="Mở menu quản trị"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#78716C] hidden sm:inline">Quản trị CMS</span>
              <span className="text-[#D8CFC2] hidden sm:inline">/</span>
              <span className="font-medium text-[#1E1B18] truncate">
                {currentNav?.label ?? 'Tổng quan'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToSite}
            className="text-xs font-medium text-[#8C4A1D] hover:text-[#6E3915] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem trang công khai
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full">
          {activeTab === 'overview' && (
            <CmsOverview overview={overview} onNavigate={(tab) => setActiveTab(tab)} />
          )}
          {activeTab === 'prayers' && (
            <CmsPrayers prayers={overview.prayers} onRefresh={handleRefresh} />
          )}
          {activeTab === 'buddhists' && (
            <CmsBuddhists buddhists={overview.buddhists} onRefresh={handleRefresh} />
          )}
          {activeTab === 'articles' && (
            <CmsArticles
              articles={overview.articles}
              media={overview.media}
              onRefresh={handleRefresh}
            />
          )}
          {activeTab === 'events' && (
            <CmsEvents
              events={overview.events}
              media={overview.media}
              onRefresh={handleRefresh}
            />
          )}
          {activeTab === 'media' && (
            <CmsMedia media={overview.media} onRefresh={handleRefresh} />
          )}
          {activeTab === 'messages' && (
            <CmsMessages
              messages={overview.messages}
              registrations={overview.registrations}
              onRefresh={handleRefresh}
            />
          )}
          {activeTab === 'settings' && (
            <CmsSettings
              settings={overview.settings}
              media={overview.media}
              onRefresh={handleRefresh}
            />
          )}
          {activeTab === 'database' && <CmsDatabase initialStatus={overview.status} />}
        </main>
      </div>
    </div>
  );
}
