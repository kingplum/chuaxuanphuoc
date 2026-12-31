import type { StorageAdapter } from './interface.ts';
import { JsonStorageAdapter } from './json-adapter.ts';
import { MysqlStorageAdapter } from './mysql-adapter.ts';

let activeAdapter: StorageAdapter | null = null;

function shouldUseMysql(): boolean {
  const explicit = (process.env.DB_DRIVER || '').trim().toLowerCase();
  if (explicit === 'json') return false;
  if (explicit === 'mysql' || explicit === 'mariadb') return true;
  return Boolean(
    process.env.DB_HOST?.trim() &&
      process.env.DB_NAME?.trim() &&
      process.env.DB_USER?.trim(),
  );
}

export async function getStorage(): Promise<StorageAdapter> {
  if (activeAdapter) return activeAdapter;

  if (shouldUseMysql()) {
    const mysqlAdapter = new MysqlStorageAdapter();
    try {
      await mysqlAdapter.init();
      activeAdapter = mysqlAdapter;
      console.log('[DB] Đã kết nối MySQL / MariaDB thành công.');
      return activeAdapter;
    } catch (err) {
      console.error(
        '[DB] Không thể kết nối MySQL/MariaDB. Tạm thời chuyển về chế độ JSON:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  const jsonAdapter = new JsonStorageAdapter(process.env.DB_JSON_PATH);
  await jsonAdapter.init();
  activeAdapter = jsonAdapter;
  console.log('[DB] Đang chạy chế độ lưu trữ JSON tại data/temple-db.json');
  return activeAdapter;
}
