'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Swal from 'sweetalert2';
import { createClient } from '@/lib/supabase/client';
import {
  PieChart,
  Package,
  Receipt,
  TrendingUp,
  ShoppingBag,
  LogOut,
  Loader2,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';

export type AlertType = 'success' | 'error' | 'warning' | 'info';

export interface NotifyOptions {
  title?: string;
  text: string;
  type?: AlertType;
  modal?: boolean;
  timer?: number;
}

export interface ConfirmOptions {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

interface AppShellProps {
  children: (ctx: {
    supabase: SupabaseClient;
    userEmail: string | null;
    notify: (opts: NotifyOptions | string, type?: AlertType) => Promise<void>;
    confirmAction: (opts: ConfirmOptions) => Promise<boolean>;
    readyCount?: number;
    totalProfit?: number;
  }) => React.ReactNode;
  readyCount?: number;
  totalProfit?: number;
  formatIDR?: (amount: number | null | undefined) => string;
}

const swalCenter = Swal.mixin({
  position: 'center',
  toast: false,
  background: '#0f172a',
  color: '#f1f5f9',
  customClass: {
    popup: 'border border-slate-800 rounded-2xl shadow-2xl max-w-md w-[92vw] sm:w-full',
    title: 'text-base sm:text-lg font-bold text-white',
    htmlContainer: 'text-xs sm:text-sm text-slate-300',
    confirmButton:
      'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm px-5 py-2.5 rounded-xl mx-1 cursor-pointer outline-none',
    cancelButton:
      'bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs sm:text-sm px-5 py-2.5 rounded-xl mx-1 cursor-pointer outline-none border border-slate-700',
  },
  buttonsStyling: false,
});

const defaultFormatIDR = (amount: number | null | undefined): string => {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

export function AppShell({
  children,
  readyCount,
  totalProfit,
  formatIDR = defaultFormatIDR,
}: AppShellProps) {
  const pathname = usePathname();

  const [supabase] = useState<SupabaseClient | null>(() => {
    try {
      return createClient();
    } catch (err) {
      console.error('Gagal menginisialisasi Supabase client:', err);
      return null;
    }
  });

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const notify = useCallback(
    async (opts: NotifyOptions | string, fallbackType: AlertType = 'success') => {
      const normalized: NotifyOptions =
        typeof opts === 'string' ? { text: opts, type: fallbackType } : opts;
      const icon = normalized.type ?? 'success';
      const defaultTitle =
        icon === 'error'
          ? 'Terjadi Kesalahan'
          : icon === 'warning'
            ? 'Perhatian'
            : icon === 'info'
              ? 'Informasi'
              : 'Berhasil';

      const useAutoClose =
        normalized.modal === true
          ? false
          : normalized.timer !== undefined
            ? true
            : icon === 'success' || icon === 'info';

      await swalCenter.fire({
        icon,
        title: normalized.title ?? defaultTitle,
        text: normalized.text,
        showConfirmButton: !useAutoClose,
        confirmButtonText: 'Oke',
        timer: useAutoClose ? (normalized.timer ?? 1400) : undefined,
        timerProgressBar: useAutoClose,
      });
    },
    []
  );

  const confirmAction = useCallback(async (opts: ConfirmOptions): Promise<boolean> => {
    const res = await swalCenter.fire({
      icon: opts.danger ? 'warning' : 'question',
      title: opts.title,
      text: opts.text,
      showCancelButton: true,
      confirmButtonText: opts.confirmText ?? 'Ya, Lanjutkan',
      cancelButtonText: opts.cancelText ?? 'Batal',
      reverseButtons: true,
      customClass: {
        popup: 'border border-slate-800 rounded-2xl shadow-2xl max-w-md w-[92vw] sm:w-full',
        title: 'text-base sm:text-lg font-bold text-white',
        htmlContainer: 'text-xs sm:text-sm text-slate-300',
        confirmButton: opts.danger
          ? 'bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm px-5 py-2.5 rounded-xl mx-1 cursor-pointer outline-none'
          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm px-5 py-2.5 rounded-xl mx-1 cursor-pointer outline-none',
        cancelButton:
          'bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs sm:text-sm px-5 py-2.5 rounded-xl mx-1 cursor-pointer outline-none border border-slate-700',
      },
    });

    return Boolean(res.isConfirmed);
  }, []);

  useEffect(() => {
    let active = true;

    if (!supabase) {
      swalCenter
        .fire({
          icon: 'error',
          title: 'Konfigurasi Supabase Bermasalah',
          text: 'Supabase client gagal dimuat. Kamu akan diarahkan ke halaman login.',
          confirmButtonText: 'Ke Halaman Login',
        })
        .finally(() => {
          window.location.href = '/login';
        });
      return;
    }

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error || !data?.session) {
          await swalCenter.fire({
            icon: 'info',
            title: 'Sesi Belum Aktif',
            text: 'Silakan login terlebih dahulu untuk mengakses data ardsecondthrift13.',
            confirmButtonText: 'Login Sekarang',
          });
          window.location.href = '/login';
          return;
        }
        setUserEmail(data.session.user.email ?? 'Owner');
        setCheckingAuth(false);
      })
      .catch(async (err) => {
        console.error('Gagal mengecek sesi login:', err);
        if (!active) return;
        await swalCenter.fire({
          icon: 'error',
          title: 'Gagal Cek Sesi',
          text: 'Terjadi kendala saat memeriksa sesi login.',
          confirmButtonText: 'Ke Halaman Login',
        });
        window.location.href = '/login';
      });

    return () => {
      active = false;
    };
  }, [supabase]);

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Keluar dari Akun?',
      text: 'Sesi login kamu saat ini akan diakhiri.',
      confirmText: 'Ya, Keluar',
      cancelText: 'Batal',
      danger: true,
    });

    if (!ok) return;

    if (!supabase) {
      window.location.href = '/login';
      return;
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      await notify({
        title: 'Gagal Keluar',
        text: error.message || 'Tidak dapat mengakhiri sesi sekarang.',
        type: 'error',
        modal: true,
      });
      return;
    }

    await swalCenter.fire({
      icon: 'success',
      title: 'Berhasil Keluar',
      text: 'Sampai jumpa lagi!',
      timer: 1200,
      showConfirmButton: false,
    });
    window.location.href = '/login';
  };

  if (checkingAuth || !supabase) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-200 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
        <p className="text-xs text-slate-400 tracking-wide">Memeriksa sesi login...</p>
      </div>
    );
  }

  const navItems = [
    { href: '/', label: 'Arus Modal', icon: PieChart },
    { href: '/stok', label: 'Stok & Kas', icon: Package, badge: readyCount },
    { href: '/pengeluaran', label: 'Pengeluaran', icon: Receipt },
    {
      href: '/laporan',
      label: 'Laporan Profit',
      icon: TrendingUp,
      profitBadge: totalProfit !== undefined ? formatIDR(totalProfit) : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200 pb-14">
      <header className="sticky top-0 z-30 bg-[#020617]/90 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
            <div className="flex items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
                  <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-slate-950 stroke-[2.5]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <h1 className="text-sm sm:text-lg font-bold tracking-tight text-white truncate">
                      ardsecondthrift13
                    </h1>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                      Kas & Stok
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                    {userEmail
                      ? `Owner: ${userEmail}`
                      : 'Pembukuan Harian, Modal Kulakan & Laba Penjualan'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-rose-950/60 text-slate-200 hover:text-rose-300 border border-slate-800 hover:border-rose-500/40 transition-all cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <nav className="grid grid-cols-2 sm:flex p-1 bg-[#0f172a] rounded-xl border border-slate-800 gap-1 sm:gap-0 w-full lg:w-auto">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20 font-semibold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={`text-[11px] sm:text-xs px-1.5 py-0.5 rounded-md shrink-0 ${
                            isActive
                              ? 'bg-slate-950/20 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {item.profitBadge !== undefined && (
                        <span
                          className={`text-[11px] sm:text-xs px-1.5 py-0.5 rounded-md shrink-0 ${
                            isActive
                              ? 'bg-slate-950/20 text-slate-950'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {item.profitBadge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={handleLogout}
                className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-rose-950/60 text-slate-200 hover:text-rose-300 border border-slate-800 hover:border-rose-500/40 transition-all cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 space-y-4 sm:space-y-6">
        {children({ supabase, userEmail, notify, confirmAction, readyCount, totalProfit })}
      </main>
    </div>
  );
}