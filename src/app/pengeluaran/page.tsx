'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  AppShell,
  type NotifyOptions,
  type ConfirmOptions,
  type AlertType,
} from '@/components/AppShell';
import {
  Plus,
  Receipt,
  Trash2,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';

interface ExpenseItem {
  id: string;
  description: string;
  category: string;
  amount: number;
  date: string;
}

const PAGE_SIZE = 10;

const CATEGORIES = [
  'Packaging',
  'Laundry',
  'Iklan/Promosi',
  'Transport/COD',
  'Lainnya',
] as const;

const formatIDR = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatInputDisplay = (val: string): string => {
  if (!val) return '';
  const num = parseInt(val.replace(/\D/g, ''), 10);
  return Number.isNaN(num) ? '' : num.toLocaleString('id-ID');
};

function PengeluaranContent({
  supabase,
  notify,
  confirmAction,
}: {
  supabase: SupabaseClient;
  notify: (opts: NotifyOptions | string, type?: AlertType) => Promise<void>;
  confirmAction: (opts: ConfirmOptions) => Promise<boolean>;
}) {
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPengeluaran, setTotalPengeluaran] = useState(0);

  const [expDesc, setExpDesc] = useState('');
  const [expCategory, setExpCategory] = useState<string>('Packaging');
  const [expAmount, setExpAmount] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<string>('Semua');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchInput.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchExpensesPage = useCallback(
    async (targetPage: number, catVal: string, searchVal: string) => {
      setLoading(true);
      const from = (targetPage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      try {
        let query = supabase
          .from('expenses')
          .select('id, description, category, amount, date', { count: 'exact' });

        if (catVal !== 'Semua') {
          query = query.eq('category', catVal);
        }

        if (searchVal) {
          query = query.ilike('description', `%${searchVal}%`);
        }

        const { data, error, count } = await query
          .order('created_at', { ascending: false })
          .range(from, to);

        if (error) {
          console.error(error.message);
          await notify({
            title: 'Gagal Memuat Pengeluaran',
            text: error.message || 'Tidak bisa memuat riwayat pengeluaran.',
            type: 'error',
            modal: true,
          });
          return;
        }

        const mapped: ExpenseItem[] = (data || []).map((row) => ({
          id: String(row.id),
          description: String(row.description || ''),
          category: String(row.category || 'Packaging'),
          amount: Number(row.amount ?? 0),
          date: String(row.date || new Date().toISOString().split('T')[0]),
        }));

        setExpenses(mapped);
        setTotalCount(count ?? 0);

        const { data: sumData, error: sumError } = await supabase.rpc('get_expenses_summary', {
          search_query: searchVal,
          category_filter: catVal,
        });

        if (!sumError && Array.isArray(sumData) && sumData[0]) {
          setTotalPengeluaran(Number(sumData[0].total_amount ?? 0));
        } else {
          setTotalPengeluaran(mapped.reduce((acc, item) => acc + item.amount, 0));
        }
      } finally {
        setLoading(false);
      }
    },
    [supabase, notify]
  );

  useEffect(() => {
    fetchExpensesPage(page, categoryFilter, debouncedSearch);
  }, [fetchExpensesPage, page, categoryFilter, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const startIndex = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, totalCount);

  const handleCategoryFilterChange = (cat: string) => {
    setPage(1);
    setCategoryFilter(cat);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdding) return;

    const numericAmount = parseInt(expAmount.replace(/\D/g, ''), 10);
    const cleanDesc = expDesc.trim();

    if (!cleanDesc) {
      await notify({
        title: 'Keterangan Kosong',
        text: 'Masukkan keterangan pengeluaran terlebih dahulu.',
        type: 'warning',
        modal: true,
      });
      return;
    }

    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      await notify({
        title: 'Nominal Tidak Valid',
        text: 'Masukkan nominal pengeluaran lebih dari Rp 0.',
        type: 'warning',
        modal: true,
      });
      return;
    }

    setIsAdding(true);
    const today = new Date().toISOString().split('T')[0];

    try {
      const { error } = await supabase.from('expenses').insert([
        {
          description: cleanDesc,
          category: expCategory,
          amount: numericAmount,
          date: today,
        },
      ]);

      if (error) {
        console.error(error.message);
        await notify({
          title: 'Gagal Menyimpan Pengeluaran',
          text: error.message || 'Terjadi kendala saat menyimpan data pengeluaran.',
          type: 'error',
          modal: true,
        });
        return;
      }

      setExpDesc('');
      setExpAmount('');
      await notify({
        text: `Pengeluaran "${cleanDesc}" (${formatIDR(numericAmount)}) dicatat.`,
        type: 'success',
      });

      if (page !== 1) {
        setPage(1);
      } else {
        await fetchExpensesPage(1, categoryFilter, debouncedSearch);
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteExpense = async (exp: ExpenseItem) => {
    const ok = await confirmAction({
      title: 'Hapus Pengeluaran Ini?',
      text: `"${exp.description}" (${formatIDR(exp.amount)}) akan dihapus permanen.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
    });

    if (!ok) return;

    const { error } = await supabase.from('expenses').delete().eq('id', exp.id);
    if (error) {
      console.error(error.message);
      await notify({
        title: 'Gagal Menghapus Pengeluaran',
        text: error.message || 'Tidak bisa menghapus catatan pengeluaran.',
        type: 'error',
        modal: true,
      });
      return;
    }

    await notify({
      text: `Catatan "${exp.description}" berhasil dihapus.`,
      type: 'success',
    });

    const nextTotal = Math.max(0, totalCount - 1);
    const nextMaxPage = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
    const targetPage = page > nextMaxPage ? nextMaxPage : page;
    setPage(targetPage);
    await fetchExpensesPage(targetPage, categoryFilter, debouncedSearch);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
            Total Pengeluaran Operasional
          </p>
          <p className="text-xl sm:text-2xl font-bold text-rose-400 mt-1">
            {formatIDR(totalPengeluaran)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {categoryFilter === 'Semua' && !debouncedSearch
              ? 'Akumulasi seluruh biaya operasional toko'
              : `Akumulasi sesuai filter (${categoryFilter}${debouncedSearch ? ` • "${debouncedSearch}"` : ''})`}
          </p>
        </div>
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 shrink-0">
          <Receipt className="w-6 h-6" />
        </div>
      </div>

      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">
        <h2 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-400" />
          Catat Pengeluaran Operasional
        </h2>

        <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <input
              type="text"
              placeholder="Keterangan (cth: Beli plastik polymailer / Laundry)"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              disabled={isAdding}
              className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 rounded-xl px-4 py-3 sm:py-2.5 text-sm text-white placeholder-slate-500 outline-none disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value)}
              disabled={isAdding}
              className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 rounded-xl px-3.5 py-3 sm:py-2.5 text-sm text-slate-200 outline-none disabled:opacity-60"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
              Rp
            </span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Nominal"
              value={formatInputDisplay(expAmount)}
              onChange={(e) => setExpAmount(e.target.value)}
              disabled={isAdding}
              className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 rounded-xl pl-8 pr-3 py-3 sm:py-2.5 text-sm text-white placeholder-slate-500 outline-none disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isAdding}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm rounded-xl px-4 py-3 sm:py-2.5 transition-all cursor-pointer flex items-center justify-center"
            >
              {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Simpan'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-3.5 sm:p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-[#020617] p-1 rounded-xl border border-slate-800 overflow-x-auto w-full sm:w-fit">
            {(['Semua', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryFilterChange(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-slate-800 text-emerald-400 border border-slate-700 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari keterangan..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full bg-[#020617] border border-slate-800 focus:border-emerald-500/70 rounded-xl pl-9 pr-3 py-2.5 sm:py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 outline-none"
            />
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-800/70 bg-[#020617]/30 flex items-center justify-between text-xs text-slate-400">
          <span>Riwayat Pengeluaran ({PAGE_SIZE} data/halaman)</span>
          <span className="font-mono text-[11px]">
            {totalCount === 0 ? '0 data' : `${startIndex}-${endIndex} / ${totalCount}`}
          </span>
        </div>

        <div className="divide-y divide-slate-800/70">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              <span>Memuat halaman {page}...</span>
            </div>
          ) : expenses.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-slate-500">
              Tidak ada catatan pengeluaran yang cocok.
            </div>
          ) : (
            expenses.map((exp) => (
              <div
                key={exp.id}
                className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/25 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm text-slate-100 break-words">
                      {exp.description}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border bg-slate-800 text-slate-300 border-slate-700 shrink-0">
                      {exp.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{exp.date}</p>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
                  <span className="font-mono font-semibold text-xs sm:text-sm text-rose-400">
                    -{formatIDR(exp.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteExpense(exp)}
                    className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Hapus catatan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-3.5 border-t border-slate-800 bg-[#020617]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Halaman <span className="font-semibold text-white">{page}</span> dari{' '}
            <span className="font-semibold text-white">{totalPages}</span>
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-medium bg-[#0f172a] hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-medium bg-[#0f172a] hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PengeluaranPage() {
  return (
    <AppShell formatIDR={formatIDR}>
      {({ supabase, notify, confirmAction }) => (
        <PengeluaranContent
          supabase={supabase}
          notify={notify}
          confirmAction={confirmAction}
        />
      )}
    </AppShell>
  );
}