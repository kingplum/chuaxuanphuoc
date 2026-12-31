import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PublicBootstrap } from './types.ts';
import { api } from './lib/api.ts';
import { formatVietnameseDate } from './lib/format.ts';
import { stripHtmlToText } from './lib/richText.ts';
import { PublicSite } from './components/public/PublicSite.tsx';
import { ArticlePage } from './components/public/ArticlePage.tsx';
import { EventPage } from './components/public/EventPage.tsx';
import { CmsApp } from './components/cms/CmsApp.tsx';

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (!content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

const RESERVED_ROOT_PATHS = new Set([
  'api',
  'admin',
  'uploads',
  'assets',
  'src',
  'node_modules',
  'public',
  'static',
  'bai-viet',
]);

function extractContentSlug(pathname: string): string | null {
  const match = /^\/([^/]+)\/?$/.exec((pathname || '').trim());
  if (!match) return null;
  let segment = match[1].trim();
  try {
    segment = decodeURIComponent(segment).trim();
  } catch {
    // keep raw segment
  }
  if (!segment) return null;
  if (segment.startsWith('@') || segment.startsWith('__') || segment.includes('.')) {
    return null;
  }
  if (RESERVED_ROOT_PATHS.has(segment.toLowerCase())) {
    return null;
  }
  return segment;
}

export default function App() {
  const [view, setView] = useState<'public' | 'admin'>(() =>
    window.location.hash === '#admin' ? 'admin' : 'public',
  );
  const [routeSlug, setRouteSlug] = useState<string | null>(() =>
    extractContentSlug(window.location.pathname),
  );
  const [publicData, setPublicData] = useState<PublicBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const data = await api.getPublicBootstrap();
      setPublicData(data);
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
    const syncLocation = () => {
      setView(window.location.hash === '#admin' ? 'admin' : 'public');
      setRouteSlug(extractContentSlug(window.location.pathname));
    };
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
    };
  }, []);

  const currentArticle = useMemo(() => {
    if (!routeSlug || !publicData) return null;
    return publicData.articles.find((a) => a.slug === routeSlug) ?? null;
  }, [routeSlug, publicData]);

  const currentEvent = useMemo(() => {
    if (!routeSlug || !publicData || currentArticle) return null;
    return publicData.events.find((e) => e.slug === routeSlug) ?? null;
  }, [routeSlug, publicData, currentArticle]);

  useEffect(() => {
    if (!publicData) return;
    const { settings } = publicData;
    const siteName = settings.templeName || 'Chùa Xuân Phước';

    if (routeSlug && currentArticle && view === 'public') {
      const title = `${currentArticle.title} — ${siteName}`;
      const desc =
        stripHtmlToText(currentArticle.excerpt || '') ||
        settings.seoDescription?.trim() ||
        settings.tagline;
      const rawImg =
        currentArticle.imageUrl?.trim() || settings.seoImage?.trim() || settings.heroImage || '';
      const img = rawImg && rawImg.startsWith('/') ? `${window.location.origin}${rawImg}` : rawImg;
      const url = `${window.location.origin}/${encodeURIComponent(currentArticle.slug)}`;

      document.title = title;
      upsertMeta('name', 'description', desc);
      upsertMeta('property', 'og:type', 'article');
      upsertMeta('property', 'og:site_name', siteName);
      upsertMeta('property', 'og:title', currentArticle.title);
      upsertMeta('property', 'og:description', desc);
      upsertMeta('property', 'og:url', url);
      upsertMeta('name', 'twitter:title', currentArticle.title);
      upsertMeta('name', 'twitter:description', desc);
      if (img) {
        upsertMeta('property', 'og:image', img);
        upsertMeta('name', 'twitter:image', img);
      }
      return;
    }

    if (routeSlug && currentEvent && view === 'public') {
      const title = `${currentEvent.title} — ${siteName}`;
      const schedule = `${formatVietnameseDate(currentEvent.solarDate)} (${currentEvent.lunarDate}) · ${currentEvent.timeRange} · ${currentEvent.location}`;
      const plainSummary = stripHtmlToText(currentEvent.summary || '');
      const desc = plainSummary ? `${schedule} — ${plainSummary}` : schedule;
      const rawImg =
        currentEvent.imageUrl?.trim() || settings.seoImage?.trim() || settings.heroImage || '';
      const img = rawImg && rawImg.startsWith('/') ? `${window.location.origin}${rawImg}` : rawImg;
      const url = `${window.location.origin}/${encodeURIComponent(currentEvent.slug)}`;

      document.title = title;
      upsertMeta('name', 'description', desc);
      upsertMeta('property', 'og:type', 'article');
      upsertMeta('property', 'og:site_name', siteName);
      upsertMeta('property', 'og:title', currentEvent.title);
      upsertMeta('property', 'og:description', desc);
      upsertMeta('property', 'og:url', url);
      upsertMeta('name', 'twitter:title', currentEvent.title);
      upsertMeta('name', 'twitter:description', desc);
      if (img) {
        upsertMeta('property', 'og:image', img);
        upsertMeta('name', 'twitter:image', img);
      }
      return;
    }

    const seoTitle = settings.seoTitle?.trim() || siteName;
    const seoDesc = settings.seoDescription?.trim() || settings.tagline;
    const rawSeoImg = settings.seoImage?.trim() || settings.heroImage || '';
    const seoImg =
      rawSeoImg && rawSeoImg.startsWith('/') ? `${window.location.origin}${rawSeoImg}` : rawSeoImg;

    document.title = seoTitle;
    upsertMeta('name', 'description', seoDesc);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:site_name', siteName);
    upsertMeta('property', 'og:title', seoTitle);
    upsertMeta('property', 'og:description', seoDesc);
    upsertMeta('property', 'og:url', `${window.location.origin}/`);
    upsertMeta('name', 'twitter:title', seoTitle);
    upsertMeta('name', 'twitter:description', seoDesc);
    if (seoImg) {
      upsertMeta('property', 'og:image', seoImg);
      upsertMeta('name', 'twitter:image', seoImg);
    }
  }, [publicData, routeSlug, currentArticle, currentEvent, view]);

  const openSlug = useCallback((slug: string) => {
    const nextUrl = `/${encodeURIComponent(slug)}`;
    if (window.location.pathname !== nextUrl || window.location.hash) {
      window.history.pushState({}, '', nextUrl);
    }
    setView('public');
    setRouteSlug(slug);
    window.scrollTo({ top: 0 });
  }, []);

  const navigateHome = useCallback((sectionId?: string) => {
    const targetUrl = sectionId ? `/#${sectionId}` : '/';
    window.history.pushState({}, '', targetUrl);
    setView('public');
    setRouteSlug(null);
    if (sectionId) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(sectionId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
          } else {
            window.scrollTo({ top: 0 });
          }
        });
      });
    } else {
      window.scrollTo({ top: 0 });
    }
  }, []);

  function openAdmin() {
    window.history.pushState({}, '', '/#admin');
    setRouteSlug(null);
    setView('admin');
    window.scrollTo({ top: 0 });
  }

  function openPublic() {
    window.history.pushState({}, '', '/');
    setRouteSlug(null);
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

  if (!publicData) return null;

  if (routeSlug) {
    if (currentEvent) {
      return (
        <EventPage
          event={currentEvent}
          allEvents={publicData.events}
          settings={publicData.settings}
          onNavigateHome={navigateHome}
          onOpenEvent={openSlug}
          onOpenAdmin={openAdmin}
        />
      );
    }
    return (
      <ArticlePage
        article={currentArticle}
        allArticles={publicData.articles}
        settings={publicData.settings}
        onNavigateHome={navigateHome}
        onOpenArticle={openSlug}
        onOpenAdmin={openAdmin}
      />
    );
  }

  return (
    <PublicSite
      data={publicData}
      onOpenArticle={openSlug}
      onOpenEvent={openSlug}
      onOpenAdmin={openAdmin}
      onRefreshPublic={loadPublicData}
    />
  );
}
