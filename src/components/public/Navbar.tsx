import { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  templeName: string;
  onOpenAdmin: () => void;
}

const NAV_ITEMS = [
  { href: '#gioi-thieu', label: 'Giới thiệu' },
  { href: '#phat-su', label: 'Phật sự' },
  { href: '#phap-thoai', label: 'Pháp thoại' },
  { href: '#thu-vien', label: 'Thư viện' },
  { href: '#tra-cuu-so', label: 'Tra cứu' },
  { href: '#lien-he', label: 'Liên hệ' },
];

export function Navbar({ templeName, onOpenAdmin }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E4DDD2]">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#dau-trang"
          className="font-serif text-xl font-semibold tracking-tight text-[#1E1B18] whitespace-nowrap shrink-0"
        >
          {templeName}
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E]" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[#1E1B18] hover:underline underline-offset-4 decoration-[#8C4A1D]/50 transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Quản trị
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#1E1B18] hover:bg-[#F3EFE8] rounded-md transition-colors cursor-pointer"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E4DDD2] bg-[#FAF8F4] px-6 py-4 space-y-3">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#1E1B18] border-b border-[#E4DDD2]/60 last:border-b-0"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenAdmin();
            }}
            className="mt-2 w-full py-2.5 px-4 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors cursor-pointer"
          >
            Quản trị CMS
          </button>
        </div>
      )}
    </header>
  );
}
