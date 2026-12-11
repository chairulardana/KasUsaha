'use client';

import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import { createClient } from '@/lib/supabase/client';
import {
  ShoppingBag,
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
} from 'lucide-react';

const INTERNAL_DOMAIN = 'ardsecondthrift.local';

const swalLogin = Swal.mixin({
  background: '#0f172a',
  color: '#f1f5f9',
  customClass: {
    popup: 'border border-slate-800 rounded-2xl shadow-2xl',
    title: 'text-base font-bold text-white',
    htmlContainer: 'text-xs sm:text-sm text-slate-300',
    confirmButton:
      'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl cursor-pointer outline-none',
  },
  buttonsStyling: false,
});

export default function LoginPage() {
  const [supabase] = useState(() => {
    try {
      return createClient();
    } catch (err) {
      console.error('Gagal menginisialisasi Supabase client:', err);
      return null;
    }
  });

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;

    if (!supabase) {
      setCheckingSession(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active && data?.session) {
          window.location.href = '/';
        }
      })
      .catch((err) => {
        console.error('Gagal mengecek sesi login:', err);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim() || !password) {
      await swalLogin.fire({
        icon: 'warning',
        title: 'Data Belum Lengkap',
        text: 'Isi username dan password terlebih dahulu.',
        confirmButtonText: 'Oke',
      });
      return;
    }

    if (!supabase) {
      await swalLogin.fire({
        icon: 'error',
        title: 'Konfigurasi Belum Siap',
        text: 'Konfigurasi Supabase belum terbaca di .env.local.',
        confirmButtonText: 'Oke',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const clean = username.trim().toLowerCase();
      const email = clean.includes('@') ? clean : `${clean}@${INTERNAL_DOMAIN}`;

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data?.session) {
        await swalLogin.fire({
          icon: 'error',
          title: 'Login Gagal',
          text: 'Username atau password yang kamu masukkan salah.',
          confirmButtonText: 'Coba Lagi',
        });
        setIsSubmitting(false);
        return;
      }

      await swalLogin.fire({
        icon: 'success',
        title: 'Login Berhasil',
        text: `Selamat datang kembali, ${data.session.user.email ?? 'Owner'}!`,
        timer: 1100,
        showConfirmButton: false,
      });
      window.location.href = '/';
    } catch (err) {
      console.error('Kesalahan saat login:', err);
      await swalLogin.fire({
        icon: 'error',
        title: 'Gangguan Koneksi',
        text: 'Terjadi gangguan koneksi ke server saat mencoba masuk.',
        confirmButtonText: 'Oke',
      });
      setIsSubmitting(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#020617] text-slate-200 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
        <p className="text-xs text-slate-400 tracking-wide">Memeriksa sesi login...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200 flex items-center justify-center px-4 py-10 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[280px] rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-[#0f172a] border border-slate-800/90 rounded-2xl p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center mb-7">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 mb-3.5">
              <ShoppingBag className="w-6 h-6 text-slate-950 stroke-[2.5]" />
            </div>

            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white">
                ardsecondthrift13
              </h1>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Kas & Stok
              </span>
            </div>

            <p className="text-xs text-slate-400 mt-1.5">
              Masuk untuk mengelola modal, stok barang & laporan profit
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="username"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Masukkan username (cth: ardscnd13)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-all disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full bg-[#020617] border border-slate-700/80 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl pl-10 pr-11 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-all disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none text-slate-950 font-semibold text-sm rounded-xl px-4 py-3 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sedang masuk...</span>
                </>
              ) : (
                <>
                  <span>Masuk ke Aplikasi</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-800/80 text-center">
            <p className="text-[11px] text-slate-500">
              Akses khusus owner <span className="text-slate-400 font-medium">ardsecondthrift13</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}