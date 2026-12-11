'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell, type NotifyOptions, type AlertType } from '@/components/AppShell';
import { PieChart, Package, Tag, Wallet, Loader2 } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';

interface ModalItem {
  id: string;
  name: string;
  buyPrice: number;
  status: 'Ready' | 'Sold';
  dateIn: string;
}

const formatIDR = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

function ArusModalContent({
  supabase,
  notify,
}: {
  supabase: SupabaseClient;
  notify: (opts: NotifyOptions | string, type?: AlertType) => Promise<void>;
}) {
  const [items, setItems] = useState<ModalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoveredSegment, setHoveredSegment] = useState<'terjual' | 'belum_laku' | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from('items')
      .select('id, name, buy_price, status, date_in')
      .order('created_at', { ascending: false })
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error(error.message);
          await notify({
            title: 'Gagal Memuat Arus Modal',
            text: error.message || 'Tidak bisa mengambil data barang dari database.',
            type: 'error',
            modal: true,
          });
        } else {
          setItems(
            (data || []).map((row) => ({
              id: String(row.id),
              name: String(row.name || ''),
              buyPrice: Number(row.buy_price ?? 0),
              status: String(row.status).toLowerCase() === 'sold' ? 'Sold' : 'Ready',
              dateIn: String(row.date_in || new Date().toISOString().split('T')[0]),
            }))
          );
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [supabase, notify]);

  const metrics = useMemo(() => {
    const readyItems = items.filter((i) => i.status === 'Ready');
    const soldItems = items.filter((i) => i.status === 'Sold');
    const totalModalKeluar = items.reduce((acc, i) => acc + i.buyPrice, 0);
    const modalBelumLaku = readyItems.reduce((acc, i) => acc + i.buyPrice, 0);
    const modalTerjual = soldItems.reduce((acc, i) => acc + i.buyPrice, 0);
    const persenBelumLaku =
      totalModalKeluar > 0 ? Math.round((modalBelumLaku / totalModalKeluar) * 100) : 0;
    const persenTerjual = totalModalKeluar > 0 ? 100 - persenBelumLaku : 0;

    return {
      totalModalKeluar,
      modalBelumLaku,
      modalTerjual,
      persenBelumLaku,
      persenTerjual,
      readyCount: readyItems.length,
      soldCount: soldItems.length,
      readyItems,
    };
  }, [items]);

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
        <p className="text-xs">Memuat data arus modal...</p>
      </div>
    );
  }

  const viewSize = 240;
  const strokeWidth = 26;
  const radius = (viewSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const belumLakuRatio =
    metrics.totalModalKeluar > 0 ? metrics.modalBelumLaku / metrics.totalModalKeluar : 0;
  const terjualRatio =
    metrics.totalModalKeluar > 0 ? metrics.modalTerjual / metrics.totalModalKeluar : 0;
  const belumLakuDash = belumLakuRatio * circumference;
  const terjualDash = terjualRatio * circumference;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-6 bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <PieChart className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">Status Modal & Stok Barang</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Porsi modal barang belum laku vs terjual
              </p>
            </div>
            <span className="text-[11px] sm:text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
              {metrics.readyCount} pcs Ready
            </span>
          </div>

          <div className="relative flex items-center justify-center my-3 sm:my-4">
            <svg
              viewBox={`0 0 ${viewSize} ${viewSize}`}
              className="w-48 h-48 sm:w-60 sm:h-60 -rotate-90 transform overflow-visible"
            >
              <circle
                cx={viewSize / 2}
                cy={viewSize / 2}
                r={radius}
                fill="transparent"
                stroke="#1e293b"
                strokeWidth={strokeWidth}
              />
              {metrics.modalBelumLaku > 0 && (
                <circle
                  cx={viewSize / 2}
                  cy={viewSize / 2}
                  r={radius}
                  fill="transparent"
                  stroke="#f59e0b"
                  strokeWidth={hoveredSegment === 'belum_laku' ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${belumLakuDash} ${circumference}`}
                  strokeDashoffset={0}
                  onMouseEnter={() => setHoveredSegment('belum_laku')}
                  onMouseLeave={() => setHoveredSegment(null)}
                  onClick={() =>
                    setHoveredSegment((prev) => (prev === 'belum_laku' ? null : 'belum_laku'))
                  }
                  className="transition-all duration-300 cursor-pointer"
                />
              )}
              {metrics.modalTerjual > 0 && (
                <circle
                  cx={viewSize / 2}
                  cy={viewSize / 2}
                  r={radius}
                  fill="transparent"
                  stroke="#10b981"
                  strokeWidth={hoveredSegment === 'terjual' ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${terjualDash} ${circumference}`}
                  strokeDashoffset={-belumLakuDash}
                  onMouseEnter={() => setHoveredSegment('terjual')}
                  onMouseLeave={() => setHoveredSegment(null)}
                  onClick={() =>
                    setHoveredSegment((prev) => (prev === 'terjual' ? null : 'terjual'))
                  }
                  className="transition-all duration-300 cursor-pointer"
                />
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-8">
              {hoveredSegment === 'terjual' ? (
                <>
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Terjual ({metrics.soldCount} pcs)
                  </span>
                  <span className="text-base sm:text-xl font-extrabold text-white mt-0.5">
                    {formatIDR(metrics.modalTerjual)}
                  </span>
                  <span className="text-[11px] sm:text-xs text-emerald-400/90 font-medium mt-0.5">
                    {metrics.persenTerjual}% total modal
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                    Belum Laku ({metrics.readyCount} pcs)
                  </span>
                  <span className="text-base sm:text-xl font-extrabold text-white mt-0.5">
                    {formatIDR(metrics.modalBelumLaku)}
                  </span>
                  <span className="text-[11px] sm:text-xs text-amber-400/90 font-medium mt-0.5">
                    {metrics.persenBelumLaku}% total modal
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-3.5 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() =>
                setHoveredSegment((prev) => (prev === 'belum_laku' ? null : 'belum_laku'))
              }
              className={`p-3 rounded-xl border transition-all cursor-pointer text-left ${
                hoveredSegment === 'belum_laku'
                  ? 'bg-amber-500/10 border-amber-500/40'
                  : 'bg-[#020617]/60 border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b] shrink-0" />
                <span className="text-xs font-medium text-slate-300 truncate">Belum Laku</span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-amber-400 mt-1 truncate">
                {formatIDR(metrics.modalBelumLaku)}
              </p>
              <p className="text-[11px] text-slate-500">
                {metrics.readyCount} pcs ({metrics.persenBelumLaku}%)
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                setHoveredSegment((prev) => (prev === 'terjual' ? null : 'terjual'))
              }
              className={`p-3 rounded-xl border transition-all cursor-pointer text-left ${
                hoveredSegment === 'terjual'
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-[#020617]/60 border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10b981] shrink-0" />
                <span className="text-xs font-medium text-slate-300 truncate">Sudah Terjual</span>
              </div>
              <p className="text-xs sm:text-sm font-bold text-emerald-400 mt-1 truncate">
                {formatIDR(metrics.modalTerjual)}
              </p>
              <p className="text-[11px] text-slate-500">
                {metrics.soldCount} pcs ({metrics.persenTerjual}%)
              </p>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-col justify-between gap-3 sm:gap-4">
          <div className="bg-[#0f172a] border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 shadow-lg">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-amber-400">
                Sisa Barang Belum Laku
              </p>
              <p className="text-xl sm:text-3xl font-extrabold text-white mt-1">
                {metrics.readyCount}{' '}
                <span className="text-sm sm:text-base font-semibold text-slate-400">
                  pcs Ready
                </span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Stok tersedia menunggu terjual
              </p>
            </div>
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
              <Package className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-amber-950/30 to-[#0f172a] border border-amber-500/35 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 shadow-lg">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-amber-400">
                Modal Barang Belum Laku
              </p>
              <p className="text-xl sm:text-3xl font-extrabold text-amber-400 mt-1 truncate">
                {formatIDR(metrics.modalBelumLaku)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Harga beli dari {metrics.readyCount} pcs stok ready
              </p>
            </div>
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Tag className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 shadow-lg">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400">
                Total Seluruh Modal Belanja
              </p>
              <p className="text-xl sm:text-3xl font-extrabold text-slate-100 mt-1 truncate">
                {formatIDR(metrics.totalModalKeluar)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Akumulasi {items.length} pcs barang (Ready + Sold)
              </p>
            </div>
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 shrink-0">
              <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Daftar Barang Belum Laku ({metrics.readyItems.length} pcs)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Rincian stok Ready beserta harga modalnya
            </p>
          </div>
          <Link
            href="/stok"
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg transition-all text-center w-full sm:w-fit"
          >
            + Kelola Stok & Closing
          </Link>
        </div>

        <div className="divide-y divide-slate-800/70">
          {metrics.readyItems.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-slate-500">
              Mantap! Semua stok barang sudah laku terjual.
            </div>
          ) : (
            metrics.readyItems.map((item) => (
              <div
                key={item.id}
                className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-800/25 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border bg-amber-500/10 border-amber-500/25 text-amber-400">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500">Masuk: {item.dateIn}</p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-mono text-xs sm:text-sm font-semibold text-amber-400">
                    {formatIDR(item.buyPrice)}
                  </p>
                  <span className="text-[11px] font-medium text-slate-400">Modal</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <AppShell formatIDR={formatIDR}>
      {({ supabase, notify }) => <ArusModalContent supabase={supabase} notify={notify} />}
    </AppShell>
  );
}