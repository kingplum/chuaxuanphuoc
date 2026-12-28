import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import type { DatabaseStatusInfo } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { formatDateTime } from '../../lib/format.ts';

interface CmsDatabaseProps {
  initialStatus: DatabaseStatusInfo;
}

export function CmsDatabase({ initialStatus }: CmsDatabaseProps) {
  const [status, setStatus] = useState<DatabaseStatusInfo>(initialStatus);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRefresh() {
    setChecking(true);
    setError(null);
    try {
      const next = await api.getDatabaseStatus();
      setStatus(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kiểm tra trạng thái cơ sở dữ liệu.');
    } finally {
      setChecking(false);
    }
  }

  async function handleDownload(type: 'json' | 'sql') {
    setDownloading(type);
    setError(null);
    try {
      if (type === 'json') {
        await api.downloadAuthenticatedFile(
          '/api/admin/database/export',
          `chua-xuan-phuoc-backup-${new Date().toISOString().slice(0, 10)}.json`,
        );
      } else {
        await api.downloadAuthenticatedFile(
          '/api/admin/database/schema',
          'chua-xuan-phuoc-schema.sql',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải tệp xuống.');
    } finally {
      setDownloading(null);
    }
  }

  const envSample = `DB_DRIVER=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=chua_xuan_phuoc
DB_USER=ten_nguoi_dung_db
DB_PASSWORD=mat_khau_db
ADMIN_PASSWORD=mat_khau_quan_tri_cms`;

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            Cơ sở dữ liệu & Triển khai CloudPanel
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Hỗ trợ lưu trữ JSON tạm thời và chuyển đổi trực tiếp sang MySQL / MariaDB chỉ với vài biến môi trường.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={checking}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#1E1B18] bg-white hover:bg-[#F3EFE8] border border-[#E4DDD2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          Kiểm tra kết nối
        </button>
      </div>

      {error && <p className="text-sm text-[#A12C24]">{error}</p>}

      {/* Active Driver Status */}
      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <p className="text-xs text-[#78716C]">Bộ lưu trữ đang hoạt động</p>
            <p className="mt-1 text-base font-semibold text-[#1E1B18]">
              {status.driver === 'mysql' ? 'MySQL / MariaDB' : 'JSON cục bộ'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#78716C]">Trạng thái kết nối</p>
            <p
              className={`mt-1 text-base font-semibold ${
                status.connected ? 'text-[#285243]' : 'text-[#A12C24]'
              }`}
            >
              {status.connected ? 'Hoạt động bình thường' : 'Mất kết nối'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#78716C]">Lần kiểm tra gần nhất</p>
            <p className="mt-1 text-sm font-medium text-[#1E1B18] tabular-nums">
              {formatDateTime(status.checkedAt)}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#E4DDD2] text-sm text-[#57534E] space-y-1">
          <p>
            <span className="font-medium text-[#1E1B18]">Đích lưu trữ:</span>{' '}
            <span className="font-mono text-xs">{status.targetDescription}</span>
          </p>
          <p>{status.message}</p>
        </div>

        <div className="pt-4 border-t border-[#E4DDD2] flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => handleDownload('json')}
            disabled={downloading !== null}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading === 'json' ? 'Đang xuất...' : 'Xuất dữ liệu sao lưu (JSON)'}
          </button>
          <button
            type="button"
            onClick={() => handleDownload('sql')}
            disabled={downloading !== null}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#1E1B18] bg-[#F3EFE8] hover:bg-[#E4DDD2] border border-[#E4DDD2] rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading === 'sql' ? 'Đang tải...' : 'Tải cấu trúc bảng (schema.sql)'}
          </button>
        </div>
      </section>

      {/* Migration Guide */}
      <section className="p-6 bg-white border border-[#E4DDD2] rounded-lg space-y-4">
        <h3 className="font-serif text-xl font-semibold text-[#1E1B18]">
          Hướng dẫn chuyển từ JSON sang MySQL / MariaDB trên CloudPanel
        </h3>
        <ol className="space-y-3 text-sm text-[#57534E] list-decimal list-inside leading-relaxed">
          <li>
            Trong CloudPanel, tạo một cơ sở dữ liệu MySQL hoặc MariaDB mới (bảng mã{' '}
            <code className="font-mono text-xs bg-[#F3EFE8] px-1.5 py-0.5 rounded">utf8mb4</code>)
            và lưu lại thông tin kết nối.
          </li>
          <li>
            Tải bản sao lưu JSON ở nút phía trên và giữ tệp{' '}
            <code className="font-mono text-xs bg-[#F3EFE8] px-1.5 py-0.5 rounded">
              data/temple-db.json
            </code>{' '}
            khi đưa mã nguồn lên máy chủ.
          </li>
          <li>
            Tạo tệp{' '}
            <code className="font-mono text-xs bg-[#F3EFE8] px-1.5 py-0.5 rounded">.env</code> trên
            máy chủ với các biến môi trường sau:
          </li>
        </ol>

        <pre className="p-4 bg-[#1E1B18] text-[#FAF8F4] font-mono text-xs rounded-md overflow-x-auto leading-relaxed">
          {envSample}
        </pre>

        <ol start={4} className="space-y-3 text-sm text-[#57534E] list-decimal list-inside leading-relaxed">
          <li>
            Chạy lệnh di chuyển dữ liệu một lần duy nhất để tự động tạo bảng và chép toàn bộ nội dung
            từ JSON sang MySQL / MariaDB:{' '}
            <code className="font-mono text-xs bg-[#F3EFE8] px-1.5 py-0.5 rounded">
              npm run migrate:mysql
            </code>
          </li>
          <li>
            Khởi động lại ứng dụng Node.js (Express). Hệ thống sẽ tự động kết nối trực tiếp MySQL /
            MariaDB và không còn phụ thuộc vào tệp JSON.
          </li>
        </ol>
      </section>
    </div>
  );
}
