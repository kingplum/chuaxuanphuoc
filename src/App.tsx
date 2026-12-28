import { useCallback, useEffect, useState } from 'react';
import type { PublicBootstrap } from './types.ts';
import { api } from './lib/api.ts';
import { PublicSite } from './components/public/PublicSite.tsx';
import { CmsApp } from './components/cms/CmsApp.tsx';

export default function App() {
  const [view, setView] = useState<'public' | 'admin'>(() =>
    window.location.hash === '#admin' ? 'admin' : 'public',
  );
  const [publicData, setPublicData] = useState<PublicBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const data = await api.getPublicBootstrap();
      setPublicData(data);
      document.title = data.settings.templeName;
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu trang web. Vui lòng thử lại.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash === '#admin' ? 'admin' : 'public');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function openAdmin() {
    window.location.hash = '#admin';
    setView('admin');
    window.scrollTo({ top: 0 });
  }

  function openPublic() {
    window.location.hash = '';
    setView('public');
    window.scrollTo({ top: 0 });
  }

  if (loading && !publicData) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center text-sm text-[#57534E]">
        Đang mở trang Chùa Xuân Phước...
      </div>
    );
  }

  if (error && !publicData) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex flex-col items-center justify-center px-6 text-center gap-4">
        <p className="font-serif text-2xl text-[#1E1B18]">Chùa Xuân Phước</p>
        <p className="text-sm text-[#A12C24]">{error}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void loadPublicData();
          }}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md cursor-pointer"
        >
          Tải lại
        </button>
      </div>
    );
  }

  if (view === 'admin') {
    return (
      <CmsApp
        templeName={publicData?.settings.templeName ?? 'Chùa Xuân Phước'}
        onBackToSite={openPublic}
        onPublicDataChanged={loadPublicData}
      />
    );
  }

  return publicData ? (
    <PublicSite
      data={publicData}
      onOpenAdmin={openAdmin}
      onRefreshPublic={loadPublicData}
    />
  ) : null;
}
