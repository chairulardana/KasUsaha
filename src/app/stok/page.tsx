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
  Check,
  Search,
  Trash2,
  RotateCcw,
  Copy,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';

type ItemStatus = 'Ready' | 'Sold';

interface ThriftItem {
  id: string;
  name: string;
  buyPrice: number;
  sellPrice: number | null;
  status: ItemStatus;
  dateIn: string;
  dateSold: string | null;
}

const PAGE_SIZE = 10;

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

function StokContent({
  supabase,
  notify,
  confirmAction,
}: {
  supabase: SupabaseClient;
  notify: (opts: NotifyOptions | string, type?: AlertType) => Promise<void>;
  confirmAction: (opts: ConfirmOptions) => Promise<boolean>;
}) {
  const [items, setItems] = useState<ThriftItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [newItemName, setNewItemName] = useState('');
  const [newItemBuyPrice, setNewItemBuyPrice] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const [inlinePrices, setInlinePrices] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Ready' | 'Sold'>('Semua');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchInput.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchItemsPage = useCallback(
    async (targetPage: number, statusVal: 'Semua' | 'Ready' | 'Sold', searchVal: string) => {
      setLoading(true);
      const from = (targetPage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      try {
        let query = supabase
          .from('items_prioritized')
          .select('id, name, buy_price, sell_price, status, date_in, date_sold', {
            count: 'exact',
          });

        if (statusVal !== 'Semua') {
          query = query.ilike('status', statusVal);
        }

        if (searchVal) {
          query = query.ilike('name', `%${searchVal}%`);
        }

        const { data, error, count } = await query
          .order('status_rank', { ascending: true })
          .order('created_at', { ascending: false })
          .range(from, to);

        if (error) {
          console.error(error.message);
          await notify({
            title: 'Gagal Memuat Stok',
            text:
              error.message ||
              'Pastikan view items_prioritized sudah dibuat di Supabase.',
            type: 'error',
            modal: true,
          });
          return;
        }

        const mapped: ThriftItem[] = (data || []).map((row) => ({
          id: String(row.id),
          name: String(row.name || ''),
          buyPrice: Number(row.buy_price ?? 0),
          sellPrice:
            row.sell_price !== null && row.sell_price !== undefined
              ? Number(row.sell_price)
              : null,
          status: String(row.status).toLowerCase() === 'sold' ? 'Sold' : 'Ready',
          dateIn: String(row.date_in || new Date().toISOString().split('T')[0]),
          dateSold: row.date_sold || null,
        }));

        setItems(mapped);
        setTotalCount(count ?? 0);
      } finally {
        setLoading(false);
      }
    },
    [supabase, notify]
  );

  useEffect(() => {
    fetchItemsPage(page, statusFilter, debouncedSearch);
  }, [fetchItemsPage, page, statusFilter, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const handleStatusChange = (tab: 'Semua' | 'Ready' | 'Sold') => {
    setPage(1);
    setStatusFilter(tab);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdding) return;

    const numericBuyPrice = parseInt(newItemBuyPrice.replace(/\D/g, ''), 10);
    const cleanName = newItemName.trim();

    if (!cleanName) {
      await notify({
        title: 'Nama Barang Kosong',
        text: 'Masukkan nama barang terlebih dahulu.',
        type: 'warning',
        modal: true,
      });
      return;
    }

    if (Number.isNaN(numericBuyPrice) || numericBuyPrice <= 0) {
      await notify({
        title: 'Harga Beli Tidak Valid',
        text: 'Masukkan nominal harga beli (modal) lebih dari Rp 0.',
        type: 'warning',
        modal: true,
      });
      return;
    }

    setIsAdding(true);
    const today = new Date().toISOString().split('T')[0];

    try {
      const { error } = await supabase.from('items').insert([
        {
          name: cleanName,
          buy_price: numericBuyPrice,
          sell_price: null,
          status: 'Ready',
          date_in: today,
          date_sold: null,
        },
      ]);

      if (error) {
        console.error(error.message);
        await notify({
          title: 'Gagal Menambah Stok',
          text: error.message || 'Terjadi kesalahan saat menyimpan barang baru.',
          type: 'error',
          modal: true,
        });
        return;
      }

      setNewItemName('');
      setNewItemBuyPrice('');
      await notify({
        text: `Stok "${cleanName}" (${formatIDR(numericBuyPrice)}) berhasil ditambahkan!`,
        type: 'success',
      });

      if (page !== 1) {
        setPage(1);
      } else {
        await fetchItemsPage(1, statusFilter, debouncedSearch);
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handleMarkAsSold = async (item: ThriftItem) => {
    if (savingId === item.id) return;
    const numericSellPrice = parseInt(inlinePrices[item.id] || '', 10);

    if (Number.isNaN(numericSellPrice) || numericSellPrice <= 0) {
      await notify({
        title: 'Harga Jual Belum Diisi',
        text: `Masukkan nominal harga jual untuk "${item.name}" terlebih dahulu.`,
        type: 'warning',
        modal: true,
      });
      return;
    }

    const profit = numericSellPrice - item.buyPrice;
    const profitText = profit >= 0 ? `+${formatIDR(profit)}` : formatIDR(profit);

    const ok = await confirmAction({
      title: 'Konfirmasi Barang Terjual?',
      text: `${item.name} — Harga Jual: ${formatIDR(numericSellPrice)} (Cuan: ${profitText})`,
      confirmText: 'Ya, Tandai Sold',
      cancelText: 'Batal',
    });

    if (!ok) return;

    setSavingId(item.id);
    const dateSold = new Date().toISOString().split('T')[0];

    try {
      const { error } = await supabase
        .from('items')
        .update({
          sell_price: numericSellPrice,
          status: 'Sold',
          date_sold: dateSold,
        })
        .eq('id', item.id);

      if (error) {
        console.error(error.message);
        await notify({
          title: 'Gagal Update Closing',
          text: error.message || 'Tidak bisa memperbarui status barang menjadi Sold.',
          type: 'error',
          modal: true,
        });
        return;
      }

      setInlinePrices((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });

      await notify({
        text: `"${item.name}" laku! Profit ${profitText} masuk ke Laporan.`,
        type: 'success',
      });

      await fetchItemsPage(page, statusFilter, debouncedSearch);
    } finally {
      setSavingId(null);
    }
  };

  const handleRevertToReady = async (item: ThriftItem) => {
    if (savingId === item.id) return;

    const ok = await confirmAction({
      title: 'Kembalikan ke Status Ready?',
      text: `Harga jual ${formatIDR(item.sellPrice)} pada "${item.name}" akan dihapus dan statusnya kembali Ready.`,
      confirmText: 'Ya, Kembalikan',
      cancelText: 'Batal',
      danger: true,
    });

    if (!ok) return;

    setSavingId(item.id);

    try {
      const { error } = await supabase
        .from('items')
        .update({ sell_price: null, status: 'Ready', date_sold: null })
        .eq('id', item.id);

      if (error) {
        console.error(error.message);
        await notify({
          title: 'Gagal Mengubah Status',
          text: error.message || 'Tidak bisa mengembalikan barang ke Ready.',
          type: 'error',
          modal: true,
        });
        return;
      }

      setInlinePrices((prev) => ({
        ...prev,
        [item.id]: item.sellPrice ? item.sellPrice.toString() : '',
      }));

      await notify({
        text: `Status "${item.name}" dikembalikan ke Ready.`,
        type: 'info',
      });

      await fetchItemsPage(page, statusFilter, debouncedSearch);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteItem = async (id: string, name: string) => {
    const ok = await confirmAction({
      title: 'Hapus Barang Ini?',
      text: `Data "${name}" akan dihapus permanen dari database.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true,
    });

    if (!ok) return;

    const { error } = await supabase.from('items').delete().eq('id', id);
    if (error) {
      console.error(error.message);
      await notify({
        title: 'Gagal Menghapus Barang',
        text: error.message || 'Tidak bisa menghapus data barang.',
        type: 'error',
        modal: true,
      });
      return;
    }

    await notify({
      text: `Barang "${name}" berhasil dihapus.`,
      type: 'success',
    });

    const nextTotal = Math.max(0, totalCount - 1);
    const nextMaxPage = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
    const targetPage = page > nextMaxPage ? nextMaxPage : page;
    setPage(targetPage);
    await fetchItemsPage(targetPage, statusFilter, debouncedSearch);
  };

  const handleCopyClosing = async (item: ThriftItem) => {
    const closingText = `ORDER CONFIRMED - ardsecondthrift13\nBarang: ${item.name}\nHarga: ${formatIDR(item.sellPrice)}\nStatus: LUNAS (Sold)\nTerima kasih sudah order!`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(closingText);
      }
      await notify({
        text: `Format closing "${item.name}" disalin ke clipboard!`,
        type: 'success',
      });
    } catch {
      await notify({
        title: 'Gagal Menyalin',
        text: 'Clipboard tidak diizinkan oleh browser. Salin manual dari teks ini:\n' + closingText,
        type: 'warning',
        modal: true,
      });
    }
  };

  const startIndex = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, totalCount);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-400" />
            Tambah Stok Masuk Baru
          </h2>
          <span className="text-xs text-slate-400 hidden sm:inline">
            Harga beli otomatis menambah catatan di Arus Modal
          </span>
        </div>

        <form onSubmit={handleAddItem} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <input
              type="text"
              placeholder="Nama barang (cth: Nike Hoodie Vintage L)"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              disabled={isAdding}
              className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-4 relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
              Rp
            </span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Harga Beli (Modal)"
              value={formatInputDisplay(newItemBuyPrice)}
              onChange={(e) => setNewItemBuyPrice(e.target.value)}
              disabled={isAdding}
              className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl pl-9 pr-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isAdding}
              className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-60 text-slate-950 font-semibold text-sm rounded-xl px-4 py-3 flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              {isAdding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Add Stok</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-3.5 sm:p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-[#020617] p-1 rounded-xl border border-slate-800 w-full sm:w-fit">
            {(['Semua', 'Ready', 'Sold'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => handleStatusChange(tab)}
                className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer text-center ${
                  statusFilter === tab
                    ? 'bg-slate-800 text-emerald-400 border border-slate-700 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama barang..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full bg-[#020617] border border-slate-800 focus:border-emerald-500/70 rounded-xl pl-9 pr-3 py-2.5 sm:py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 outline-none"
            />
          </div>
        </div>

        <div className="bg-emerald-500/5 border-b border-emerald-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300/90">
          <div className="flex items-center gap-2">
           
             
          </div>
          <span className="text-slate-400 font-mono text-[11px]">
            {totalCount === 0 ? '0 data' : `${startIndex}-${endIndex} / ${totalCount}`}
          </span>
        </div>

        {/* Tampilan HP (Card List tanpa geser tabel) */}
        <div className="md:hidden divide-y divide-slate-800/70">
          {loading ? (
            <div className="py-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              <span>Memuat halaman {page}...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 px-4 text-center text-slate-500 text-sm">
              Tidak ada barang yang cocok dengan pencarian atau filter.
            </div>
          ) : (
            items.map((item) => {
              const isSold = item.status === 'Sold';
              const currentInputVal = inlinePrices[item.id] || '';
              const itemProfit = isSold ? (item.sellPrice || 0) - item.buyPrice : 0;
              const isBusy = savingId === item.id;

              return (
                <div
                  key={item.id}
                  className={`p-4 space-y-3 ${
                    isSold ? 'bg-emerald-950/10' : 'bg-[#0f172a]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-100 break-words">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Masuk: {item.dateIn} • Modal:{' '}
                        <span className="font-mono text-slate-300">
                          {formatIDR(item.buyPrice)}
                        </span>
                      </p>
                    </div>

                    {isSold ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Sold
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/25 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        Ready
                      </span>
                    )}
                  </div>

                  {!isSold ? (
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="Nominal harga jual..."
                          value={formatInputDisplay(currentInputVal)}
                          onChange={(e) =>
                            setInlinePrices((prev) => ({
                              ...prev,
                              [item.id]: e.target.value.replace(/\D/g, ''),
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleMarkAsSold(item);
                            }
                          }}
                          disabled={isBusy}
                          className="w-full bg-[#020617] border border-slate-700 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 rounded-xl pl-8 pr-3 py-2.5 text-sm text-emerald-300 font-medium placeholder-slate-600 outline-none transition-all disabled:opacity-60"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleMarkAsSold(item)}
                        disabled={isBusy}
                        title="Simpan & Tandai Laku"
                        className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-all shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Check className="w-4 h-4 stroke-[2.5]" />
                            <span>Laku</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id, item.name)}
                        title="Hapus barang"
                        className="p-2.5 rounded-xl bg-[#020617] border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
                      <div>
                        <p className="font-mono text-sm font-bold text-emerald-400">
                          Laku: {formatIDR(item.sellPrice)}
                        </p>
                        <p className="text-[11px] text-emerald-500/85">
                          Cuan:{' '}
                          {itemProfit >= 0
                            ? `+${formatIDR(itemProfit)}`
                            : formatIDR(itemProfit)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyClosing(item)}
                          title="Salin format closing"
                          className="p-2 rounded-xl bg-[#020617] border border-slate-800 text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevertToReady(item)}
                          disabled={isBusy}
                          title="Kembalikan ke Ready"
                          className="p-2 rounded-xl bg-[#020617] border border-slate-800 text-slate-300 hover:text-amber-400 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id, item.name)}
                          title="Hapus barang"
                          className="p-2 rounded-xl bg-[#020617] border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Tampilan Tablet / Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-[#020617]/40">
                <th className="py-3.5 px-4">Nama Barang</th>
                <th className="py-3.5 px-4">Tgl Masuk</th>
                <th className="py-3.5 px-4">Harga Beli</th>
                <th className="py-3.5 px-4 min-w-[210px]">Harga Jual (Isi Saat Laku)</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-xs">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
                      <span>Memuat halaman {page}...</span>
                    </div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                    Tidak ada barang yang cocok dengan pencarian atau filter.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const isSold = item.status === 'Sold';
                  const currentInputVal = inlinePrices[item.id] || '';
                  const itemProfit = isSold ? (item.sellPrice || 0) - item.buyPrice : 0;
                  const isBusy = savingId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isSold
                          ? 'bg-emerald-950/10 hover:bg-emerald-950/20'
                          : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-medium text-slate-100">{item.name}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-400">{item.dateIn}</td>
                      <td className="py-3.5 px-4 font-mono text-sm text-slate-300">
                        {formatIDR(item.buyPrice)}
                      </td>
                      <td className="py-3.5 px-4">
                        {!isSold ? (
                          <div className="flex items-center gap-1.5">
                            <div className="relative flex-1">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                                Rp
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="Nominal laku..."
                                value={formatInputDisplay(currentInputVal)}
                                onChange={(e) =>
                                  setInlinePrices((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value.replace(/\D/g, ''),
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleMarkAsSold(item);
                                  }
                                }}
                                disabled={isBusy}
                                className="w-full bg-[#020617] border border-slate-700 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 rounded-lg pl-8 pr-2.5 py-1.5 text-sm text-emerald-300 font-medium placeholder-slate-600 outline-none transition-all disabled:opacity-60"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleMarkAsSold(item)}
                              disabled={isBusy}
                              title="Simpan & Tandai Laku"
                              className="p-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 border border-emerald-500/30 transition-all shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4 stroke-[2.5]" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col">
                            <span className="font-mono font-semibold text-emerald-400">
                              {formatIDR(item.sellPrice)}
                            </span>
                            <span className="text-[11px] text-emerald-500/80">
                              Cuan:{' '}
                              {itemProfit >= 0
                                ? `+${formatIDR(itemProfit)}`
                                : formatIDR(itemProfit)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {isSold ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            Sold
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/25">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            Ready
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {isSold && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopyClosing(item)}
                                title="Salin format closing orderan"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevertToReady(item)}
                                disabled={isBusy}
                                title="Edit ulang harga jual (kembalikan ke Ready)"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id, item.name)}
                            title="Hapus barang"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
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

export default function StokPage() {
  return (
    <AppShell formatIDR={formatIDR}>
      {({ supabase, notify, confirmAction }) => (
        <StokContent supabase={supabase} notify={notify} confirmAction={confirmAction} />
      )}
    </AppShell>
  );
}