'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { AppShell, type NotifyOptions, type AlertType } from '@/components/AppShell';
import {
  ShoppingBag,
  Tag,
  Percent,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';

interface SoldItem {
  id: string;
  name: string;
  buyPrice: number;
  sellPrice: number;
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

function LaporanContent({
  supabase,
  notify,
}: {
  supabase: SupabaseClient;
  notify: (opts: NotifyOptions | string, type?: AlertType) => Promise<void>;
}) {
  const [soldItems, setSoldItems] = useState<SoldItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [summary, setSummary] = useState({
    totalOmzet: 0,
    modalTerjual: 0,
    totalProfit: 0,
    soldCount: 0,
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchInput.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchSoldPage = useCallback(
    async (targetPage: number, searchVal: string) => {
      setLoading(true);
      const from = (targetPage - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      try {
        let query = supabase
          .from('items')
          .select('id, name, buy_price, sell_price, date_in, date_sold', {
            count: 'exact',
          })
          .ilike('status', 'sold');

        if (searchVal) {
          query = query.ilike('name', `%${searchVal}%`);
        }

        const { data, error, count } = await query
          .order('created_at', { ascending: false })
          .range(from, to);

        if (error) {
          console.error(error.message);
          await notify({
            title: 'Gagal Memuat Laporan',
            text: error.message || 'Tidak bisa mengambil data laporan profit.',
            type: 'error',
            modal: true,
          });
          return;
        }

        const mapped: SoldItem[] = (data || []).map((row) => ({
          id: String(row.id),
          name: String(row.name || ''),
          buyPrice: Number(row.buy_price ?? 0),
          sellPrice: Number(row.sell_price ?? 0),
          dateIn: String(row.date_in || new Date().toISOString().split('T')[0]),
          dateSold: row.date_sold || null,
        }));

        setSoldItems(mapped);
        setTotalCount(count ?? 0);

        const { data: sumData, error: sumError } = await supabase.rpc('get_sold_summary', {
          search_query: searchVal,
        });

        if (!sumError && Array.isArray(sumData) && sumData[0]) {
          setSummary({
            totalOmzet: Number(sumData[0].total_omzet ?? 0),
            modalTerjual: Number(sumData[0].modal_terjual ?? 0),
            totalProfit: Number(sumData[0].total_profit ?? 0),
            soldCount: Number(sumData[0].sold_count ?? count ?? 0),
          });
        } else {
          const omzet = mapped.reduce((acc, i) => acc + i.sellPrice, 0);
          const modal = mapped.reduce((acc, i) => acc + i.buyPrice, 0);
          setSummary({
            totalOmzet: omzet,
            modalTerjual: modal,
            totalProfit: omzet - modal,
            soldCount: count ?? mapped.length,
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [supabase, notify]
  );

  useEffect(() => {
    fetchSoldPage(page, debouncedSearch);
  }, [fetchSoldPage, page, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const startIndex = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, totalCount);
  const avgMargin =
    summary.totalOmzet > 0 ? Math.round((summary.totalProfit / summary.totalOmzet) * 100) : 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Total Omzet (Penjualan)
            </p>
            <ShoppingBag className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-white mt-2">
            {formatIDR(summary.totalOmzet)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Total pemasukan dari {summary.soldCount} item terjual
          </p>
        </div>

        <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
              Modal Barang Terjual
            </p>
            <Tag className="w-4 h-4 text-teal-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-teal-400 mt-2">
            {formatIDR(summary.modalTerjual)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Total harga beli khusus barang yang sudah laku
          </p>
        </div>

        <div className="bg-gradient-to-br from-emerald-950/60 to-[#0f172a] border border-emerald-500/40 rounded-2xl p-5 shadow-lg shadow-emerald-950/20">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              Total Profit (Laba Penjualan)
            </p>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Percent className="w-3 h-3" />
              Margin {avgMargin}%
            </span>
          </div>
          <p
            className={`text-2xl sm:text-3xl font-extrabold mt-2 ${
              summary.totalProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatIDR(summary.totalProfit)}
          </p>
          <p className="text-xs text-emerald-300/70 mt-1">
            Selisih murni Harga Jual - Harga Beli
          </p>
        </div>
      </div>

      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Rincian Profit Barang Terjual (Sold)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Diambil {PAGE_SIZE} data per halaman langsung dari Supabase
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari barang terjual..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full bg-[#020617] border border-slate-800 focus:border-emerald-500/70 rounded-xl pl-9 pr-3 py-2.5 sm:py-2 text-xs sm:text-sm text-slate-200 placeholder-slate-500 outline-none"
              />
            </div>

            <span className="px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 w-fit font-mono">
              {totalCount === 0 ? '0 data' : `${startIndex}-${endIndex} / ${totalCount}`}
            </span>
          </div>
        </div>

        {/* Tampilan HP (Card List) */}
        <div className="md:hidden divide-y divide-slate-800/70">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              <span>Memuat halaman {page}...</span>
            </div>
          ) : soldItems.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-slate-500">
              Belum ada barang terjual yang cocok dengan pencarian.
            </div>
          ) : (
            soldItems.map((item) => {
              const profit = item.sellPrice - item.buyPrice;
              return (
                <div key={item.id} className="p-4 space-y-2 hover:bg-slate-800/25">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-100 break-words">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Laku: {item.dateSold || item.dateIn}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                        profit >= 0
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {profit >= 0 ? `+${formatIDR(profit)}` : formatIDR(profit)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>
                      Modal: <strong className="font-mono text-slate-300">{formatIDR(item.buyPrice)}</strong>
                    </span>
                    <span>
                      Jual: <strong className="font-mono text-emerald-400">{formatIDR(item.sellPrice)}</strong>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tampilan Tablet / Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-[#020617]/40">
                <th className="py-3.5 px-5">Nama Barang</th>
                <th className="py-3.5 px-5">Tgl Laku</th>
                <th className="py-3.5 px-5">Harga Beli</th>
                <th className="py-3.5 px-5">Harga Jual</th>
                <th className="py-3.5 px-5 text-right">Profit / Untung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-xs text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
                      <span>Memuat halaman {page}...</span>
                    </div>
                  </td>
                </tr>
              ) : soldItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Belum ada barang yang terjual. Isi harga jual di tab Stok & Kas.
                  </td>
                </tr>
              ) : (
                soldItems.map((item) => {
                  const profit = item.sellPrice - item.buyPrice;
                  return (
                    <tr key={item.id} className="hover:bg-slate-800/25 transition-colors">
                      <td className="py-3.5 px-5 font-medium text-slate-100">{item.name}</td>
                      <td className="py-3.5 px-5 text-xs text-slate-400">
                        {item.dateSold || item.dateIn}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-slate-300">
                        {formatIDR(item.buyPrice)}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-slate-200">
                        {formatIDR(item.sellPrice)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg ${
                            profit >= 0
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {profit >= 0 ? `+${formatIDR(profit)}` : formatIDR(profit)}
                        </span>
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

export default function LaporanPage() {
  return (
    <AppShell formatIDR={formatIDR}>
      {({ supabase, notify }) => <LaporanContent supabase={supabase} notify={notify} />}
    </AppShell>
  );
}