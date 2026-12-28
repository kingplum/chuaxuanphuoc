import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { BuddhistProfile, LifeStatus } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { BUDDHIST_GROUPS, LIFE_STATUS_LABELS, formatVietnameseDate } from '../../lib/format.ts';

interface CmsBuddhistsProps {
  buddhists: BuddhistProfile[];
  onRefresh: () => Promise<void>;
}

interface BuddhistFormState {
  fullName: string;
  dharmaName: string;
  phone: string;
  email: string;
  birthYear: string;
  address: string;
  groupName: string;
  hasTakenRefuge: boolean;
  lifeStatus: LifeStatus;
  deathLunarDate: string;
  note: string;
}

function emptyForm(defaultRefuge = true): BuddhistFormState {
  return {
    fullName: '',
    dharmaName: '',
    phone: '',
    email: '',
    birthYear: '',
    address: '',
    groupName: BUDDHIST_GROUPS[0],
    hasTakenRefuge: defaultRefuge,
    lifeStatus: 'living',
    deathLunarDate: '',
    note: '',
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function CmsBuddhists({ buddhists, onRefresh }: CmsBuddhistsProps) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('Tất cả');
  const [refugeFilter, setRefugeFilter] = useState<'yes' | 'no' | 'all'>('yes');
  const [lifeFilter, setLifeFilter] = useState<'all' | LifeStatus>('all');
  const [editing, setEditing] = useState<BuddhistProfile | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmingRefuge, setConfirmingRefuge] = useState(false);
  const [form, setForm] = useState<BuddhistFormState>(() => emptyForm(true));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ordainedCount = useMemo(
    () => buddhists.filter((b) => b.hasTakenRefuge).length,
    [buddhists],
  );
  const pendingCount = buddhists.length - ordainedCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buddhists.filter((b) => {
      if (groupFilter !== 'Tất cả' && b.groupName !== groupFilter) return false;
      if (refugeFilter === 'yes' && !b.hasTakenRefuge) return false;
      if (refugeFilter === 'no' && b.hasTakenRefuge) return false;
      const life: LifeStatus = b.lifeStatus === 'deceased' ? 'deceased' : 'living';
      if (lifeFilter !== 'all' && life !== lifeFilter) return false;
      if (!q) return true;
      return (
        b.fullName.toLowerCase().includes(q) ||
        b.dharmaName.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q) ||
        (b.deathLunarDate || '').toLowerCase().includes(q)
      );
    });
  }, [buddhists, search, groupFilter, refugeFilter, lifeFilter]);

  function openCreate() {
    setEditing(null);
    setCreating(true);
    setConfirmingRefuge(false);
    setForm(emptyForm(refugeFilter !== 'no'));
    setError(null);
    setNotice(null);
  }

  function openEdit(b: BuddhistProfile, precheckRefuge = false) {
    setCreating(false);
    setEditing(b);
    setConfirmingRefuge(precheckRefuge);
    setForm({
      fullName: b.fullName,
      dharmaName: b.dharmaName,
      phone: b.phone,
      email: b.email,
      birthYear: b.birthYear ? String(b.birthYear) : '',
      address: b.address,
      groupName: b.groupName,
      hasTakenRefuge: precheckRefuge ? true : b.hasTakenRefuge,
      lifeStatus: b.lifeStatus === 'deceased' ? 'deceased' : 'living',
      deathLunarDate: b.deathLunarDate || '',
      note: b.note,
    });
    setError(null);
    setNotice(null);
  }

  function closeEditor() {
    setCreating(false);
    setEditing(null);
    setConfirmingRefuge(false);
    setError(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const parsedYear = form.birthYear.trim() ? Number(form.birthYear.trim()) : null;
    if (parsedYear !== null && (Number.isNaN(parsedYear) || parsedYear < 1900)) {
      setError('Năm sinh chưa hợp lệ.');
      setSaving(false);
      return;
    }
    const trimmedDeathLunar = form.deathLunarDate.trim();
    if (form.lifeStatus === 'deceased' && !trimmedDeathLunar) {
      setError('Vui lòng nhập ngày tháng mất (Âm lịch) khi tình trạng là Chết.');
      setSaving(false);
      return;
    }
    const payload = {
      fullName: form.fullName.trim(),
      dharmaName: form.dharmaName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      birthYear: parsedYear,
      address: form.address.trim(),
      groupName: form.groupName,
      hasTakenRefuge: form.hasTakenRefuge,
      lifeStatus: form.lifeStatus,
      deathLunarDate: form.lifeStatus === 'deceased' ? trimmedDeathLunar : '',
      note: form.note.trim(),
    };
    try {
      if (editing) {
        await api.updateBuddhist(editing.id, payload);
        if (confirmingRefuge && payload.hasTakenRefuge) {
          setNotice('Đã xác nhận Quy y Tam Bảo và chuyển vào danh sách Phật tử chính thức.');
        } else {
          setNotice('Đã cập nhật hồ sơ.');
        }
      } else {
        await api.createBuddhist(payload);
        setNotice(
          payload.hasTakenRefuge
            ? 'Đã thêm Phật tử đã quy y mới.'
            : 'Đã thêm đơn đăng ký Quy y chờ xác nhận.',
        );
      }
      await onRefresh();
      closeEditor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu hồ sơ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await api.deleteBuddhist(id);
      setConfirmDeleteId(null);
      setNotice('Đã xóa hồ sơ Phật tử.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa hồ sơ Phật tử.');
    }
  }

  function handleExportCsv() {
    const header = [
      'Họ và tên',
      'Pháp danh',
      'Số điện thoại',
      'Email',
      'Năm sinh',
      'Địa chỉ',
      'Ban / Đạo tràng',
      'Quy y Tam Bảo',
      'Tình trạng',
      'Ngày mất (Âm lịch)',
      'Ghi chú',
      'Ngày đăng ký',
    ];
    const rows = filtered.map((b) =>
      [
        escapeCsvCell(b.fullName),
        escapeCsvCell(b.dharmaName),
        escapeCsvCell(b.phone),
        escapeCsvCell(b.email),
        escapeCsvCell(b.birthYear ?? ''),
        escapeCsvCell(b.address),
        escapeCsvCell(b.groupName),
        escapeCsvCell(b.hasTakenRefuge ? 'Đã quy y (Phật tử)' : 'Chờ quy y'),
        escapeCsvCell(LIFE_STATUS_LABELS[b.lifeStatus] ?? 'Sống'),
        escapeCsvCell(b.lifeStatus === 'deceased' ? b.deathLunarDate : ''),
        escapeCsvCell(b.note),
        escapeCsvCell(formatVietnameseDate(b.createdAt)),
      ].join(','),
    );
    const csvContent = `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `danh-sach-phat-tu-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4DDD2]">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#1E1B18]">
            Quản lý Phật tử &amp; Quy y
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Chỉ hồ sơ đã quy y Tam Bảo mới là Phật tử chính thức. Các đơn đăng ký Quy y chưa xác nhận nằm tại mục Chờ quy y.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium text-[#1E1B18] bg-white hover:bg-[#F3EFE8] border border-[#E4DDD2] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm hồ sơ
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 text-sm text-[#285243] bg-[#285243]/8 border border-[#285243]/25 rounded-md">
          {notice}
        </div>
      )}
      {error && !creating && !editing && (
        <p className="text-sm text-[#A12C24]" role="alert">
          {error}
        </p>
      )}

      {/* Refuge Status Tabs & Filters */}
      <div className="flex flex-col gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F3EFE8] border border-[#E4DDD2] rounded-md self-start">
          {(
            [
              { id: 'yes', label: `Phật tử đã quy y (${ordainedCount})` },
              { id: 'no', label: `Chờ quy y (${pendingCount})` },
              { id: 'all', label: `Tất cả (${buddhists.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setRefugeFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                refugeFilter === t.id ? 'bg-white text-[#1E1B18]' : 'text-[#57534E] hover:text-[#1E1B18]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm họ tên, pháp danh, SĐT, địa chỉ..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E4DDD2] rounded-md focus:border-[#8C4A1D] focus:outline-none"
            />
          </div>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18]"
            aria-label="Lọc theo ban sinh hoạt"
          >
            <option value="Tất cả">Tất cả ban / đạo tràng</option>
            {BUDDHIST_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={lifeFilter}
            onChange={(e) => setLifeFilter(e.target.value as 'all' | LifeStatus)}
            className="px-3 py-2 text-sm bg-white border border-[#E4DDD2] rounded-md text-[#1E1B18]"
            aria-label="Lọc theo tình trạng sống hoặc chết"
          >
            <option value="all">Mọi tình trạng</option>
            <option value="living">Sống</option>
            <option value="deceased">Chết</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E4DDD2] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F4] text-xs text-[#78716C] border-b border-[#E4DDD2]">
              <tr>
                <th className="py-3 px-4 font-medium">Họ tên &amp; Pháp danh</th>
                <th className="py-3 px-4 font-medium">Liên hệ &amp; Địa chỉ</th>
                <th className="py-3 px-4 font-medium">Ban / Đạo tràng</th>
                <th className="py-3 px-4 font-medium">Tình trạng</th>
                <th className="py-3 px-4 font-medium">Quy y</th>
                <th className="py-3 px-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DDD2]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#78716C]">
                    {refugeFilter === 'no'
                      ? 'Không có đơn đăng ký Quy y nào đang chờ xác nhận.'
                      : 'Chưa có hồ sơ phù hợp.'}
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const isDeceased = b.lifeStatus === 'deceased';
                  return (
                    <tr key={b.id} className="hover:bg-[#FAF8F4]/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1E1B18]">
                          {b.fullName}
                          {b.birthYear ? (
                            <span className="ml-1.5 text-xs font-normal text-[#78716C] tabular-nums">
                              ({b.birthYear})
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-[#8C4A1D] mt-0.5">
                          {b.hasTakenRefuge
                            ? b.dharmaName
                              ? `Pháp danh: ${b.dharmaName}`
                              : 'Chưa cập nhật pháp danh'
                            : 'Chưa quy y — chưa là Phật tử'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#1E1B18] tabular-nums">{b.phone}</p>
                        <p className="text-xs text-[#78716C] truncate max-w-[200px]">
                          {b.address || b.email || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#57534E] whitespace-nowrap">{b.groupName}</td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <span
                          className={
                            isDeceased ? 'font-medium text-[#57534E]' : 'font-medium text-[#285243]'
                          }
                        >
                          {LIFE_STATUS_LABELS[b.lifeStatus] ?? 'Sống'}
                        </span>
                        {isDeceased && (
                          <p className="text-[11px] text-[#78716C] mt-0.5">
                            {b.deathLunarDate || 'Chưa ghi ngày mất (ÂL)'}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-medium">
                        {b.hasTakenRefuge ? (
                          <span className="text-[#285243]">Đã quy y</span>
                        ) : (
                          <span className="text-[#8C4A1D]">Chờ quy y</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === b.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDelete(b.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-[#A12C24] rounded cursor-pointer"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-[#57534E] cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1">
                            {!b.hasTakenRefuge && (
                              <button
                                type="button"
                                onClick={() => openEdit(b, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#285243] hover:bg-[#285243]/10 border border-[#285243]/25 rounded transition-colors cursor-pointer mr-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Xác nhận Quy y
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(b, false)}
                              className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#1E1B18] hover:bg-[#F3EFE8] rounded transition-colors cursor-pointer"
                              aria-label={`Sửa ${b.fullName}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(b.id)}
                              className="inline-flex items-center justify-center w-8 h-8 text-[#57534E] hover:text-[#A12C24] hover:bg-[#A12C24]/10 rounded transition-colors cursor-pointer"
                              aria-label={`Xóa ${b.fullName}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {(creating || editing) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/50 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-[#E4DDD2] rounded-lg shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-[#E4DDD2]">
              <h3 className="font-serif text-xl font-semibold text-[#1E1B18]">
                {confirmingRefuge
                  ? 'Xác nhận Quy y Tam Bảo'
                  : editing
                    ? 'Cập nhật hồ sơ'
                    : 'Thêm hồ sơ Phật tử / Quy y'}
              </h3>
              <button
                type="button"
                onClick={closeEditor}
                className="w-9 h-9 inline-flex items-center justify-center text-[#57534E] hover:bg-[#F3EFE8] rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Họ và tên *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Pháp danh
                  </label>
                  <input
                    type="text"
                    value={form.dharmaName}
                    onChange={(e) => setForm({ ...form, dharmaName: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Năm sinh
                  </label>
                  <input
                    type="number"
                    min={1900}
                    max={new Date().getFullYear()}
                    value={form.birthYear}
                    onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md tabular-nums focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Ban / Đạo tràng
                  </label>
                  <select
                    value={form.groupName}
                    onChange={(e) => setForm({ ...form, groupName: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                  >
                    {BUDDHIST_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">Địa chỉ</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <span className="block text-xs font-medium text-[#57534E] mb-1.5">
                    Tình trạng
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'living', label: 'Sống' },
                        { id: 'deceased', label: 'Chết' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            lifeStatus: opt.id,
                            deathLunarDate: opt.id === 'living' ? '' : form.deathLunarDate,
                          })
                        }
                        className={`px-3 py-2 text-sm font-medium border rounded-md transition-colors cursor-pointer ${
                          form.lifeStatus === opt.id
                            ? 'bg-[#8C4A1D] text-white border-[#8C4A1D]'
                            : 'bg-[#FAF8F4] text-[#57534E] border-[#E4DDD2] hover:text-[#1E1B18]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.lifeStatus === 'deceased' && (
                  <div>
                    <label className="block text-xs font-medium text-[#57534E] mb-1.5">
                      Ngày tháng mất (Âm lịch) *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.deathLunarDate}
                      onChange={(e) => setForm({ ...form, deathLunarDate: e.target.value })}
                      placeholder="VD: 18 tháng 10 Âm lịch"
                      className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1.5">Ghi chú</label>
                <textarea
                  rows={2}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF8F4] border border-[#E4DDD2] rounded-md focus:bg-white focus:border-[#8C4A1D] focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-[#1E1B18] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasTakenRefuge}
                  onChange={(e) => setForm({ ...form, hasTakenRefuge: e.target.checked })}
                  className="w-4 h-4 accent-[#8C4A1D]"
                />
                Đã quy y Tam Bảo (xác nhận là Phật tử chính thức)
              </label>

              {error && (
                <p className="text-sm text-[#A12C24]" role="alert">
                  {error}
                </p>
              )}
            </div>

            <div className="sticky bottom-0 px-6 py-4 bg-[#FAF8F4] border-t border-[#E4DDD2] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={closeEditor}
                className="px-4 py-2 text-sm text-[#57534E] hover:text-[#1E1B18] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#8C4A1D] hover:bg-[#6E3915] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {saving
                  ? 'Đang lưu...'
                  : confirmingRefuge
                    ? 'Xác nhận Quy y'
                    : editing
                      ? 'Lưu thay đổi'
                      : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
