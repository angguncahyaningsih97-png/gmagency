/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Info,
  Loader2,
  Monitor,
  ShieldCheck,
  Smartphone,
  Terminal,
  Usb,
} from 'lucide-react';
import { requestPhoneFarmSsoUrl } from '../lib/auth';
import { toast } from '../utils/toast';

interface PhoneFarmConsoleViewProps {
  onBackToDashboard: () => void;
}

const CONSOLE_LOCAL_URL = 'http://127.0.0.1:47831';
const CONSOLE_ZIP_URL = 'https://github.com/ItzMeFah/gm-agency-console/archive/refs/heads/main.zip';
const SCRCPY_ZIP_URL = 'https://github.com/Genymobile/scrcpy/releases/download/v3.3.4/scrcpy-win64-v3.3.4.zip';
const ADB_PLATFORM_TOOLS_URL = 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip';

export const PhoneFarmConsoleView: React.FC<PhoneFarmConsoleViewProps> = ({
  onBackToDashboard,
}) => {
  const [isOpeningConsole, setIsOpeningConsole] = useState(false);

  const handleOpenWebConsole = async () => {
    if (isOpeningConsole) return;
    setIsOpeningConsole(true);
    try {
      const result = await requestPhoneFarmSsoUrl();
      if (!result.ok || !result.redirectUrl) {
        toast.error(result.error || 'Akses ditolak — khusus Super Admin');
        return;
      }
      const opened = window.open(result.redirectUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        toast.error('Popup tab baru diblokir browser. Izinkan popup untuk membuka Phone Farm Console.');
      }
    } finally {
      setIsOpeningConsole(false);
    }
  };

  const steps = [
    {
      num: '1',
      title: 'Ekstrak File Console',
      text: (
        <>
          Ekstrak file Console ke folder bebas di PC Windows (mis.{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-[#10243e]">
            C:\GM-Agency
          </code>
          ).
        </>
      ),
      icon: Download,
    },
    {
      num: '2',
      title: 'Siapkan Scrcpy & ADB',
      text: (
        <>
          Ekstrak Scrcpy ke{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-[#10243e]">
            tools\scrcpy\
          </code>{' '}
          dan ADB Platform-Tools ke{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-[#10243e]">
            tools\platform-tools\
          </code>
          .
        </>
      ),
      icon: Terminal,
    },
    {
      num: '3',
      title: 'Hubungkan HP & Jalankan',
      text: (
        <>
          Hubungkan HP Android (USB Debugging aktif), lalu jalankan{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-[#10243e]">
            START-GM-Agency.bat
          </code>
          .
        </>
      ),
      icon: Usb,
    },
  ];

  return (
    <section
      id="phone-farm-console-panel"
      className="mx-auto max-w-5xl space-y-6 font-sans"
    >
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-[#10243e] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Dashboard</span>
        </button>
      </div>

      {/* Main Hero Header Card (Navy #10243e) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-[#10243e] px-5 py-7 text-white sm:px-8 sm:py-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
                  <span>GM AGENCY</span>
                </span>
                <span className="inline-flex items-center rounded-md border border-sky-300/30 bg-sky-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-100">
                  Super Admin SSO
                </span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                GM AGENCY · Phone Farm Console
              </h1>

              <p className="max-w-2xl text-sm font-medium leading-relaxed text-slate-200">
                Kontrol perangkat Android USB (ADB &amp; Scrcpy) — khusus Super Admin SSO
              </p>
            </div>

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white">
              <Smartphone className="h-6 w-6" />
            </div>
          </div>

          {/* Primary Console Launch Actions */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              disabled={isOpeningConsole}
              onClick={() => { void handleOpenWebConsole(); }}
              id="btn-open-phone-farm-web"
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-[#10243e] shadow-sm transition-colors hover:bg-slate-100 active:scale-[0.99] disabled:opacity-70 disabled:cursor-wait cursor-pointer sm:w-auto"
            >
              {isOpeningConsole ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Monitor className="h-4 w-4 shrink-0" />
              )}
              <span>{isOpeningConsole ? 'Membuka Console...' : 'Buka Console Web'}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
            </button>

            <a
              href={CONSOLE_LOCAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              id="link-open-phone-farm-local"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/5 px-4 py-3 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/15 hover:text-white sm:w-auto"
            >
              <Terminal className="h-3.5 w-3.5 shrink-0 text-sky-200" />
              <span>Alternatif lokal: {CONSOLE_LOCAL_URL}</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
            </a>
          </div>
        </div>

        {/* Body Content */}
        <div className="space-y-6 p-5 sm:p-8">
          {/* Info Callout */}
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-700">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#10243e]" />
            <p className="text-xs font-medium leading-relaxed sm:text-sm">
              Web cloud hanya berfungsi sebagai antarmuka. Setiap PC Windows operator yang mengontrol
              HP via USB wajib memasang file console lokal, ADB, dan Scrcpy.
            </p>
          </div>

          {/* Two Required Direct Download Buttons */}
          <div className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Unduhan Paket Lokal Operator (Windows)
            </h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Download Button 1 (Primary) */}
              <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <a
                  href={CONSOLE_ZIP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  id="btn-download-gm-console"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#10243e] px-4 py-3 text-center text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#19355a] active:scale-[0.99] sm:text-sm"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download File Console (GM Agency / Fahrisme)</span>
                </a>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Jika repo private, login GitHub atau ganti dengan link Google Drive paket lengkap
                </p>
              </div>

              {/* Download Button 2 (Outline) */}
              <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <a
                  href={SCRCPY_ZIP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  id="btn-download-scrcpy"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#10243e] bg-white px-4 py-3 text-center text-xs font-extrabold text-[#10243e] transition-colors hover:bg-slate-50 active:scale-[0.99] sm:text-sm"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download ADB &amp; Scrcpy (Windows v3.3.4)</span>
                </a>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  ADB terbaru resmi Google:{' '}
                  <a
                    href={ADB_PLATFORM_TOOLS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#10243e] underline decoration-slate-300 underline-offset-2 transition-colors hover:text-blue-700 hover:decoration-blue-500 break-all"
                  >
                    platform-tools-latest-windows.zip
                  </a>
                </p>
              </div>
            </div>
          </div>

          {/* 3-Step Quick Guide */}
          <div className="space-y-3 border-t border-slate-200 pt-6">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Panduan Singkat 3 Langkah
            </h2>

            <ol className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {steps.map((step) => {
                const StepIcon = step.icon;
                return (
                  <li
                    key={step.num}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#10243e] text-xs font-black text-white tabular-nums">
                        {step.num}
                      </span>
                      <StepIcon className="h-4 w-4 text-slate-400" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xs font-extrabold text-[#10243e]">
                        {step.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {step.text}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
};
