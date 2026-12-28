import { useState, type FormEvent } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import type { AuthStatus } from '../../types.ts';
import { api, setSessionToken } from '../../lib/api.ts';

interface CmsLoginProps {
  templeName: string;
  authStatus: AuthStatus;
  onSuccess: () => void;
  onBackToSite: () => void;
}

export function CmsLogin({ templeName, authStatus, onSuccess, onBackToSite }: CmsLoginProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = authStatus.needsSetup;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 8) {
        setError('Mật khẩu quản trị cần tối thiểu 8 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Hai lần nhập mật khẩu chưa khớp.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = isSetup
        ? await api.setupAdminPassword(password)
        : await api.login(password);
      setSessionToken(result.token);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xác thực không thành công.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] flex flex-col justify-center items-center px-6 py-12">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#57534E] hover:text-[#1E1B18] mb-8 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại trang web {templeName}
        </button>

        <div className="bg-white border border-[#E4DDD2] rounded-lg p-8">
          <div className="w-10 h-10 rounded-md bg-[#F3EFE8] text-[#8C4A1D] flex items-center justify-center mb-5">
            <Lock className="w-5 h-5" strokeWidth={1.75} />
          </div>

          <h1 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            {isSetup ? 'Thiết lập mật khẩu quản trị lần đầu' : 'Đăng nhập quản trị CMS'}
          </h1>
          <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
            {isSetup
              ? 'Hệ thống chưa được đặt biến môi trường ADMIN_PASSWORD. Hãy khởi tạo mật khẩu quản trị để bảo vệ trang CMS. Khi đưa lên CloudPanel, bạn có thể đặt ADMIN_PASSWORD trong tệp .env để cố định.'
              : `Nhập mật khẩu quản trị để cập nhật nội dung, lịch Phật sự và thư viện hình ảnh của ${templeName}.`}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="cms-password" className="block text-xs font-medium text-[#57534E] mb-1.5">
                {isSetup ? 'Mật khẩu quản trị mới (tối thiểu 8 ký tự)' : 'Mật khẩu quản trị'}
              </label>
              <input
                id="cms-password"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="cms-password-confirm"
                  className="block text-xs font-medium text-[#57534E] mb-1.5"
                >
                  Xác nhận lại mật khẩu
                </label>
                <input
                  id="cms-password-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md text-[#1E1B18] focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p className="text-sm text-[#A12C24]" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              {submitting
                ? 'Đang xử lý...'
                : isSetup
                  ? 'Lưu mật khẩu và vào CMS'
                  : 'Đăng nhập'}
            </button>
          </form>

          {authStatus.authMode === 'env' && (
            <p className="mt-5 text-xs text-[#78716C] border-t border-[#E4DDD2] pt-4">
              Đang sử dụng mật khẩu từ biến môi trường máy chủ (ADMIN_PASSWORD).
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
