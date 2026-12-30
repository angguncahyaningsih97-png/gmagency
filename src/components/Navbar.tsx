/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import GMLogo from './GMLogo';
import { Language } from '../types';
import { TRANSLATIONS } from '../lib/translations';
import { RefreshCw, LogOut, Sun, Moon, Menu, X, Wallet, Package, User, TrendingUp, ShoppingBag, Star, MapPin, QrCode, Download, ExternalLink, Instagram, Image as ImageIcon, Scissors, Loader2, Smartphone } from 'lucide-react';

import { requestWithSessionFallback, requestPhoneFarmSsoUrl, setViewAsShpSlot, isSuperAdminSsoAuthorized, type AuthUser } from '../lib/auth';
import { toast } from '../utils/toast';

interface NavbarProps {
  currentLang: Language;
  onLangChange: (lang: Language) => void;
  currentView: 'home' | 'admin' | 'not-found';
  adminUser: AuthUser | null | undefined;
  viewAsSlot: string | null;
  canAccessPhoneFarm?: boolean;
  onViewChange: (view: 'home' | 'admin') => void;
  supabaseConnected: boolean;
  theme?: 'light' | 'dark';
  onThemeToggle?: () => void;
  isAdminSidebarOpen?: boolean;
  onAdminSidebarOpenChange?: (open: boolean) => void;
}

export default function Navbar({
  currentLang,
  onLangChange,
  currentView,
  adminUser,
  viewAsSlot,
  canAccessPhoneFarm: serverCanAccessPhoneFarm = false,
  onViewChange,
  supabaseConnected,
  theme = 'dark',
  onThemeToggle,
  isAdminSidebarOpen,
  onAdminSidebarOpenChange
}: NavbarProps) {
  const t = TRANSLATIONS[currentLang];

  const [internalSidebarOpen, setInternalSidebarOpen] = useState(false);
  const isSidebarOpen = isAdminSidebarOpen !== undefined ? isAdminSidebarOpen : internalSidebarOpen;

  const setSidebarOpen = (updater: boolean | ((prev: boolean) => boolean)) => {
    const nextValue = typeof updater === 'function' ? updater(isSidebarOpen) : updater;
    if (onAdminSidebarOpenChange) {
      onAdminSidebarOpenChange(nextValue);
    } else {
      setInternalSidebarOpen(nextValue);
    }
  };

  const [activeAdminSection, setActiveAdminSection] = useState<{ tab: string; settingsTab: string }>({
    tab: 'shopee_orders',
    settingsTab: 'products'
  });
  const [activeShpTab, setActiveShpTab] = useState<'shopee' | 'maps' | 'report_maps'>('shopee');
  const [isOpeningClipper, setIsOpeningClipper] = useState(false);
  const [isOpeningPhoneFarm, setIsOpeningPhoneFarm] = useState(false);

  type LandingNavId = 'home' | 'service' | 'reviews' | 'about';
  const [activeLandingNav, setActiveLandingNav] = useState<LandingNavId>('home');
  const [hoveredLandingNav, setHoveredLandingNav] = useState<LandingNavId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdminAuth = adminUser?.role === 'admin';
  const isShpAuth = adminUser?.role === 'adminshp';
  const isSuperAdminOnly = Boolean(isAdminAuth && !isShpAuth && !viewAsSlot);
  const isAdminShpSession = Boolean((!isAdminAuth && isShpAuth) || (isAdminAuth && viewAsSlot));
  const canShowAdminSidebar = Boolean(currentView === 'admin' && (isSuperAdminOnly || isAdminShpSession));
  const canAccessPhoneFarm = isSuperAdminSsoAuthorized(adminUser, viewAsSlot, serverCanAccessPhoneFarm);

  const getAdminDisplayName = (): string => {
    if (isSuperAdminOnly) {
      return 'Super Admin';
    }
    try {
      const targetSlot = viewAsSlot || adminUser?.slot || adminUser?.inputer || adminUser?.username || '';
      const normalized = (targetSlot || '').trim().toLowerCase();
      if (normalized === 'adminshp1' || normalized === 'adminera' || normalized === 'era') return 'Admin Era';
      if (normalized === 'adminshp2' || normalized === 'admincika' || normalized === 'cika') return 'Admin Cika';
      if (normalized === 'adminshp3' || normalized === 'adminvira' || normalized === 'vira') return 'Admin Vira';
      if (normalized === 'adminshp4' || normalized === 'adminarok' || normalized === 'arok' || normalized === 'adminali' || normalized === 'ali' || normalized === 'fadhluali') return 'Admin Arok';

      if (targetSlot) {
        const cleaned = targetSlot.replace(/\b(ali|fadhluali)\b/gi, 'Arok').trim();
        return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      }
      return 'Admin SHP';
    } catch {
      return 'Admin SHP';
    }
  };

  const adminDisplayName = getAdminDisplayName();

  useEffect(() => {
    if (!canShowAdminSidebar && isSidebarOpen) {
      setSidebarOpen(false);
    }
  }, [canShowAdminSidebar, isSidebarOpen]);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  useEffect(() => {
    const handleTabChanged = (e: Event) => {
      const custom = e as CustomEvent<{ activeTab?: string; activeSettingsTab?: string }>;
      if (custom?.detail) {
        setActiveAdminSection({
          tab: custom.detail.activeTab || 'shopee_orders',
          settingsTab: custom.detail.activeSettingsTab || 'products'
        });
      }
    };
    const handleShpTabChanged = (e: Event) => {
      const custom = e as CustomEvent<{ activeTab?: 'shopee' | 'maps' | 'report_maps' }>;
      if (custom?.detail?.activeTab) {
        setActiveShpTab(custom.detail.activeTab);
      }
    };
    window.addEventListener('admin-tab-changed', handleTabChanged);
    window.addEventListener('adminshp-tab-changed', handleShpTabChanged);
    return () => {
      window.removeEventListener('admin-tab-changed', handleTabChanged);
      window.removeEventListener('adminshp-tab-changed', handleShpTabChanged);
    };
  }, []);

  // Scroll-spy for landing page navigation underline
  useEffect(() => {
    if (currentView !== 'home') {
      setMobileMenuOpen(false);
      return;
    }

    const updateActiveSection = () => {
      const scrollY = window.scrollY;
      const viewportBottom = scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;

      const aboutEl = document.getElementById('landing-about');
      const reviewsEl = document.getElementById('landing-testimonials');
      const serviceEl = document.getElementById('services-catalogue');

      const triggerLine = scrollY + 140;

      if (
        viewportBottom >= docHeight - 60 ||
        (aboutEl && aboutEl.offsetTop <= scrollY + window.innerHeight * 0.65)
      ) {
        setActiveLandingNav('about');
      } else if (reviewsEl && reviewsEl.offsetTop <= triggerLine) {
        setActiveLandingNav('reviews');
      } else if (serviceEl && serviceEl.offsetTop <= triggerLine) {
        setActiveLandingNav('service');
      } else {
        setActiveLandingNav('home');
      }
    };

    updateActiveSection();
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    return () => window.removeEventListener('scroll', updateActiveSection);
  }, [currentView]);

  const landingNavItems: { id: LandingNavId; label: string; targetId: string }[] = [
    { id: 'home', label: 'Home', targetId: 'home-hero' },
    { id: 'service', label: 'Service', targetId: 'services-catalogue' },
    { id: 'reviews', label: 'Reviews', targetId: 'landing-testimonials' },
    { id: 'about', label: 'About', targetId: 'landing-about' },
  ];

  const handleLandingNavClick = (item: { id: LandingNavId; targetId: string }) => {
    setActiveLandingNav(item.id);
    setHoveredLandingNav(null);
    setMobileMenuOpen(false);

    if (item.id === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(item.targetId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const navigateSidebar = (eventName: string, urlPath?: string) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    if (urlPath) {
      window.history.pushState(null, '', urlPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    window.dispatchEvent(new CustomEvent(eventName));
  };

  const handleOpenClipperStudio = async () => {
    if (isOpeningClipper) return;
    if (!canShowAdminSidebar || !adminUser || (adminUser.role !== 'admin' && adminUser.role !== 'adminshp')) {
      toast.error('Hanya akun Admin aktif yang dapat mengakses Clipper Studio.');
      return;
    }

    setIsOpeningClipper(true);
    try {
      const response = await requestWithSessionFallback('/api/sso/clipper-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      const data = await response.json().catch(() => ({} as { error?: string; redirectUrl?: string }));
      if (!response.ok) {
        if (response.status === 401) {
          toast.error('Sesi login telah berakhir. Silakan login kembali.');
        } else if (response.status === 403) {
          toast.error('Akses ke Clipper Studio tidak diizinkan untuk akun ini.');
        } else {
          toast.error(data.error || 'Gagal membuat tiket SSO ke Clipper Studio.');
        }
        return;
      }

      if (!data.redirectUrl || typeof data.redirectUrl !== 'string') {
        toast.error('Server tidak mengembalikan URL tujuan Clipper Studio.');
        return;
      }

      const parsed = new URL(data.redirectUrl);
      const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
        toast.error('URL tujuan Clipper Studio tidak aman.');
        return;
      }

      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setSidebarOpen(false);
      }
      window.location.assign(parsed.toString());
    } catch {
      toast.error('Tidak dapat terhubung ke server SSO Clipper Studio. Coba lagi.');
    } finally {
      setIsOpeningClipper(false);
    }
  };

  const handleOpenPhoneFarmConsole = async () => {
    if (isOpeningPhoneFarm) return;
    if (!canAccessPhoneFarm) {
      toast.error('Akses ditolak — khusus Super Admin');
      return;
    }

    setIsOpeningPhoneFarm(true);
    try {
      const result = await requestPhoneFarmSsoUrl();
      if (!result.ok || !result.redirectUrl) {
        toast.error(result.error || 'Akses ditolak — khusus Super Admin');
        return;
      }

      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setSidebarOpen(false);
      }
      const opened = window.open(result.redirectUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        toast.error('Popup tab baru diblokir browser. Izinkan popup untuk membuka Phone Farm Console.');
      }
    } finally {
      setIsOpeningPhoneFarm(false);
    }
  };

  interface SidebarMenuItem {
    id: string;
    label: string;
    badge?: string;
    icon: React.ComponentType<{ className?: string }>;
    isActive: boolean;
    disabled?: boolean;
    onClick: () => void;
  }

  interface SidebarMenuGroup {
    title: string;
    items: SidebarMenuItem[];
  }

  const clipperMenuGroup: SidebarMenuGroup = {
    title: 'Aplikasi Eksternal',
    items: [
      {
        id: isSuperAdminOnly ? 'menu-item-clipper-studio' : 'sidebar-shp-item-clipper-studio',
        label: isOpeningClipper ? 'Membuka Clipper Studio...' : 'Clipper Studio',
        icon: isOpeningClipper ? Loader2 : Scissors,
        isActive: false,
        disabled: isOpeningClipper,
        onClick: () => { void handleOpenClipperStudio(); }
      }
    ]
  };

  const superAdminGroups: SidebarMenuGroup[] = [
    {
      title: 'Manajemen & Keuangan',
      items: [
        {
          id: 'menu-item-keuangan',
          label: 'Keuangan & Omset',
          icon: Wallet,
          isActive: activeAdminSection.tab === 'keuangan',
          onClick: () => navigateSidebar('admin-navigate-keuangan', '/superadmin/keuangan')
        },
        {
          id: 'menu-item-edit-katalog',
          label: 'Edit Katalog',
          icon: Package,
          isActive: activeAdminSection.tab === 'settings' && activeAdminSection.settingsTab === 'products',
          onClick: () => navigateSidebar('admin-navigate-katalog', '/superadmin/settings')
        },
        {
          id: 'menu-item-cms-hero-stats',
          label: 'CMS Count Delivery',
          icon: TrendingUp,
          isActive: activeAdminSection.tab === 'settings' && activeAdminSection.settingsTab === 'hero_stats',
          onClick: () => navigateSidebar('admin-navigate-hero-stats', '/superadmin/settings')
        },
        {
          id: 'menu-item-cms-testimonials',
          label: 'CMS Testimoni',
          icon: ImageIcon,
          isActive: activeAdminSection.tab === 'settings' && activeAdminSection.settingsTab === 'testimonials',
          onClick: () => navigateSidebar('admin-navigate-testimonials', '/superadmin/settings')
        }
      ]
    },
    {
      title: 'Sistem & Konfigurasi',
      items: [
        {
          id: 'menu-item-qris-config',
          label: 'Konfigurasi QRIS',
          icon: QrCode,
          isActive: activeAdminSection.tab === 'settings' && activeAdminSection.settingsTab === 'qris_config',
          onClick: () => navigateSidebar('admin-navigate-qris', '/superadmin/settings')
        },
        {
          id: 'menu-item-app-install',
          label: 'Pasang Aplikasi',
          icon: Download,
          isActive: activeAdminSection.tab === 'settings' && activeAdminSection.settingsTab === 'app_install',
          onClick: () => navigateSidebar('admin-navigate-app-install', '/superadmin/settings')
        }
      ]
    },
    ...(canAccessPhoneFarm
      ? [
          {
            title: 'Operasional Perangkat',
            items: [
              {
                id: 'menu-item-phone-farm-console',
                label: isOpeningPhoneFarm ? 'Membuka Console...' : 'Phone Farm Console',
                badge: 'GM AGENCY',
                icon: isOpeningPhoneFarm ? Loader2 : Smartphone,
                isActive: activeAdminSection.tab === 'phone_farm',
                disabled: isOpeningPhoneFarm,
                onClick: () => { void handleOpenPhoneFarmConsole(); }
              }
            ]
          }
        ]
      : []),
    clipperMenuGroup
  ];

  const adminShpGroups: SidebarMenuGroup[] = [
    {
      title: 'Menu Workspace',
      items: [
        {
          id: 'sidebar-shp-item-shopee',
          label: 'Report Sosmed & Spam WA',
          icon: ShoppingBag,
          isActive: activeShpTab === 'shopee',
          onClick: () => navigateSidebar('adminshp-navigate-shopee')
        },
        {
          id: 'sidebar-shp-item-reviews',
          label: 'Review Orders',
          icon: Star,
          isActive: activeShpTab === 'maps',
          onClick: () => navigateSidebar('adminshp-navigate-maps')
        },
        {
          id: 'sidebar-shp-item-reports',
          label: 'Report Orders',
          icon: MapPin,
          isActive: activeShpTab === 'report_maps',
          onClick: () => navigateSidebar('adminshp-navigate-report-maps')
        }
      ]
    },
    clipperMenuGroup
  ];

  const activeSidebarGroups = isSuperAdminOnly ? superAdminGroups : adminShpGroups;

  return (
    <>
      <header className={`sticky top-0 z-[65] w-full border-b backdrop-blur-md shrink-0 transition-colors duration-300 ${
        currentView === 'home'
          ? (theme === 'dark'
              ? 'border-slate-800 bg-slate-950/80 shadow-lg shadow-black/20 text-white'
              : 'border-slate-200 bg-white/80 shadow-sm text-slate-900')
          : 'border-slate-200 bg-white/95 shadow-xs text-slate-900'
      }`}>
        <div className={`mx-auto flex h-16 items-center justify-between px-4 sm:px-6 ${
          currentView === 'admin' && canShowAdminSidebar ? 'w-full' : 'max-w-7xl lg:px-8'
        }`}>
          
          {/* Logo brand or Admin Title */}
          {currentView === 'admin' ? (
            <div className="relative flex items-center gap-2.5 sm:gap-3" id="admin-logo-status-container">
              {/* Layout spacer aligned with the fixed animated Hamburger-to-X toggle button */}
              {canShowAdminSidebar && (
                <div className="h-9 w-9 shrink-0" aria-hidden="true" />
              )}

              <div 
                onClick={() => {
                  if (!isAdminAuth && !isShpAuth) {
                    onViewChange('home');
                  }
                }}
                className={`flex items-center gap-2 ${!isAdminAuth && !isShpAuth ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''}`}
                title={!isAdminAuth && !isShpAuth ? "Kembali ke Beranda" : undefined}
              >
                <GMLogo size="xs" showSubtitle={false} hideText={true} />
                <span className="text-xs sm:text-sm font-black tracking-wider font-sans uppercase text-slate-800 whitespace-nowrap">
                  ADMIN WORKING SPACE
                </span>
              </div>
            </div>
          ) : (
          /* Clean Logo & Brand Lockup without white capsule, adapting to Light/Dark Mode */
          <div 
            onClick={() => handleLandingNavClick({ id: 'home', targetId: 'home-hero' })} 
            className="flex cursor-pointer transition-opacity duration-200 hover:opacity-90 py-1 items-center justify-center shrink-0"
            id="brand-logo-container"
          >
            <GMLogo size="sm" showSubtitle={true} theme={theme} />
          </div>
        )}

        {/* Centered Desktop Navigation for Home View (Home, Service, Reviews, About) */}
        {currentView === 'home' && (
          <LayoutGroup id="landing-header-nav">
            <nav
              aria-label="Primary Navigation"
              onMouseLeave={() => setHoveredLandingNav(null)}
              className="hidden md:flex items-center gap-8"
            >
              {landingNavItems.map((item) => {
                const highlightedId = hoveredLandingNav ?? activeLandingNav;
                const isLineVisible = highlightedId === item.id;
                const isCurrent = activeLandingNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    id={`nav-link-${item.id}`}
                    onClick={() => handleLandingNavClick(item)}
                    onMouseEnter={() => setHoveredLandingNav(item.id)}
                    onFocus={() => setHoveredLandingNav(item.id)}
                    onBlur={() => setHoveredLandingNav(null)}
                    className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none ${
                      isLineVisible || isCurrent
                        ? theme === 'dark'
                          ? 'text-white'
                          : 'text-slate-950'
                        : theme === 'dark'
                          ? 'text-slate-400 hover:text-white'
                          : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isLineVisible && (
                      <motion.span
                        layoutId="landing-nav-sliding-line"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className={`absolute left-0 right-0 -bottom-0.5 h-[2px] ${
                          theme === 'dark' ? 'bg-white' : 'bg-slate-900'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>
        )}

        {/* Action controls */}
        <div className="flex items-center gap-1.5 sm:gap-3" id="nav-actions">

          {/* Minimalist icon-only top-right actions for Super Admin & Admin SHP */}
          {currentView === 'admin' && canShowAdminSidebar && (
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Transparent Icon-Only Refresh */}
              <button
                type="button"
                onClick={() => {
                  if (isAdminShpSession) {
                    window.dispatchEvent(new CustomEvent('adminshp-refresh'));
                  } else {
                    window.dispatchEvent(new CustomEvent('admin-refresh'));
                  }
                }}
                className="flex h-8 w-8 items-center justify-center bg-transparent border-0 shadow-none p-0 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
                title="Refresh Data"
                aria-label="Refresh Data"
                id={isAdminShpSession && !isAdminAuth ? 'nav-refresh-adminshp' : 'nav-refresh-admin'}
              >
                <RefreshCw className="h-[18px] w-[18px]" />
              </button>

              {/* Transparent Icon-Only Log Out / Exit */}
              <button
                type="button"
                onClick={() => {
                  if (viewAsSlot) {
                    setViewAsShpSlot(null);
                  } else if (isAdminShpSession) {
                    window.dispatchEvent(new CustomEvent('adminshp-logout'));
                  } else {
                    window.dispatchEvent(new CustomEvent('admin-logout'));
                  }
                }}
                className="flex h-8 w-8 items-center justify-center bg-transparent border-0 shadow-none p-0 text-slate-500 hover:text-red-600 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-lg"
                title={viewAsSlot ? "Kembali ke Super Admin" : "Keluar"}
                aria-label={viewAsSlot ? "Kembali ke Super Admin" : "Keluar"}
                id={isAdminShpSession && !isAdminAuth ? 'nav-logout-adminshp' : 'nav-logout-admin'}
              >
                <LogOut className="h-[18px] w-[18px]" />
              </button>

              {/* Flat Profile Icon + Admin Name (Shown to the right of Exit icon when sidebar is hidden to the left) */}
              <AnimatePresence initial={false}>
                {!isSidebarOpen && (
                  <motion.div
                    key="nav-hidden-sidebar-profile"
                    initial={{ opacity: 0, x: 6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center gap-1.5 text-slate-600 select-none pl-0.5"
                    id={isAdminShpSession && !isAdminAuth ? 'nav-identity-adminshp' : 'nav-identity-superadmin'}
                    title={adminDisplayName}
                  >
                    <User className="h-[18px] w-[18px] text-slate-500 shrink-0" />
                    <span className="text-xs font-semibold text-slate-600 whitespace-nowrap truncate max-w-[110px] sm:max-w-none">
                      {adminDisplayName}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Minimalist Flat Top-Right Utilities on Landing Page (No rounded borders/pills) */}
          {currentView === 'home' && (
            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              {/* WhatsApp (+62 859-2109-5666) */}
              <a
                href="https://wa.me/6285921095666"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp GM Agency (+62 859-2109-5666)"
                title="WhatsApp +62 859-2109-5666"
                id="header-whatsapp-link"
                className={`hidden sm:inline-flex p-1 transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[18px] w-[18px]"
                  aria-hidden="true"
                >
                  <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
                  <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
                </svg>
              </a>

              {/* Instagram (@gmagency.id) */}
              <a
                href="https://www.instagram.com/gmagency.id/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram @gmagency.id"
                title="Instagram @gmagency.id"
                id="header-instagram-link"
                className={`hidden sm:inline-flex p-1 transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <Instagram className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </a>

              {/* TikTok (@gmagency__) */}
              <a
                href="https://www.tiktok.com/@gmagency__"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok @gmagency__"
                title="TikTok @gmagency__"
                id="header-tiktok-link"
                className={`hidden sm:inline-flex p-1 transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[18px] w-[18px]"
                  aria-hidden="true"
                >
                  <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
                </svg>
              </a>

              {/* Subtle Hairline Divider */}
              <span
                aria-hidden="true"
                className={`hidden sm:inline-block h-4 w-px ${
                  theme === 'dark' ? 'bg-slate-800' : 'bg-slate-300'
                }`}
              />

              {/* Unboxed ID | EN Language Toggle */}
              <div className="flex items-center gap-1.5 text-xs tracking-wide whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onLangChange('id')}
                  id="lang-toggle-id"
                  className={`py-1 transition-colors cursor-pointer ${
                    currentLang === 'id'
                      ? theme === 'dark'
                        ? 'font-bold text-white'
                        : 'font-bold text-slate-950'
                      : theme === 'dark'
                        ? 'font-medium text-slate-500 hover:text-slate-200'
                        : 'font-medium text-slate-400 hover:text-slate-800'
                  }`}
                >
                  ID
                </button>
                <span
                  aria-hidden="true"
                  className={theme === 'dark' ? 'text-slate-700' : 'text-slate-300'}
                >
                  |
                </span>
                <button
                  type="button"
                  onClick={() => onLangChange('en')}
                  id="lang-toggle-en"
                  className={`py-1 transition-colors cursor-pointer ${
                    currentLang === 'en'
                      ? theme === 'dark'
                        ? 'font-bold text-white'
                        : 'font-bold text-slate-950'
                      : theme === 'dark'
                        ? 'font-medium text-slate-500 hover:text-slate-200'
                        : 'font-medium text-slate-400 hover:text-slate-800'
                  }`}
                >
                  EN
                </button>
              </div>

              {/* Icon-Only Theme Switcher (Unboxed) */}
              {onThemeToggle && (
                <button
                  type="button"
                  onClick={onThemeToggle}
                  title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  id="theme-toggle-button"
                  className={`p-1 transition-colors cursor-pointer ${
                    theme === 'dark'
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {theme === 'dark' ? (
                    <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  ) : (
                    <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  )}
                </button>
              )}

              {/* Mobile Hamburger Toggle */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
                className={`md:hidden p-1 transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {mobileMenuOpen ? (
                  <X className="h-5 w-5" strokeWidth={1.75} />
                ) : (
                  <Menu className="h-5 w-5" strokeWidth={1.75} />
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Dropdown Nav for Home View */}
      <AnimatePresence>
        {currentView === 'home' && mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className={`md:hidden border-t px-4 py-3 ${
              theme === 'dark'
                ? 'border-slate-800 bg-slate-950/95'
                : 'border-slate-200 bg-white/95'
            }`}
          >
            <nav aria-label="Mobile Navigation" className="flex flex-col">
              {landingNavItems.map((item) => {
                const isActive = activeLandingNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleLandingNavClick(item)}
                    className={`flex items-center justify-between py-2.5 text-sm font-medium border-b last:border-b-0 transition-colors text-left cursor-pointer ${
                      theme === 'dark' ? 'border-slate-800/80' : 'border-slate-100'
                    } ${
                      isActive
                        ? theme === 'dark'
                          ? 'text-white font-semibold'
                          : 'text-slate-950 font-semibold'
                        : theme === 'dark'
                          ? 'text-slate-400'
                          : 'text-slate-600'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className={`h-[2px] w-6 ${
                          theme === 'dark' ? 'bg-white' : 'bg-slate-900'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
              <div
                className={`sm:hidden flex items-center gap-5 pt-3 mt-1 border-t ${
                  theme === 'dark' ? 'border-slate-800/80' : 'border-slate-200'
                }`}
              >
                <a
                  href="https://wa.me/6285921095666"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 text-xs font-medium ${
                    theme === 'dark' ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
                    <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
                  </svg>
                  <span>WhatsApp</span>
                </a>
                <a
                  href="https://www.instagram.com/gmagency.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 text-xs font-medium ${
                    theme === 'dark' ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <Instagram className="h-4 w-4" strokeWidth={1.75} />
                  <span>Instagram</span>
                </a>
                <a
                  href="https://www.tiktok.com/@gmagency__"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 text-xs font-medium ${
                    theme === 'dark' ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
                  </svg>
                  <span>TikTok</span>
                </a>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>

      {/* ROLE-SCOPED ADMIN SIDEBAR (Super Admin & All Admin SHP Roles, hidden on Login Portal) */}
      {canShowAdminSidebar && (
        <>
          <button
            type="button"
            onClick={() => setSidebarOpen(prev => !prev)}
            aria-expanded={isSidebarOpen}
            aria-controls="admin-sidebar-panel"
            aria-label={isSidebarOpen ? 'Tutup Sidebar Admin' : 'Buka Sidebar Admin'}
            title={isSidebarOpen ? 'Tutup Sidebar' : 'Buka Menu Admin'}
            id="admin-hamburger-btn"
            className="fixed top-3.5 left-4 sm:left-6 z-[70] flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-colors duration-200 cursor-pointer shadow-sm active:scale-95 border border-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="relative flex h-4 w-4 items-center justify-center" aria-hidden="true">
              <motion.span
                className="absolute h-[2px] w-4 rounded-full bg-current"
                initial={false}
                animate={isSidebarOpen ? { y: 0, rotate: 45 } : { y: -5, rotate: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.span
                className="absolute h-[2px] w-4 rounded-full bg-current"
                initial={false}
                animate={isSidebarOpen ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.span
                className="absolute h-[2px] w-4 rounded-full bg-current"
                initial={false}
                animate={isSidebarOpen ? { y: 0, rotate: -45 } : { y: 5, rotate: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              />
            </span>
          </button>

          <AnimatePresence>
            {isSidebarOpen && (
              <motion.aside
                key="admin-sidebar-panel"
                id="admin-sidebar-panel"
                aria-label={isSuperAdminOnly ? 'Navigasi Utama Super Admin' : 'Navigasi Admin SHP'}
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="fixed top-16 bottom-0 left-0 z-[60] flex w-[272px] sm:w-[280px] flex-col bg-white border-r border-slate-200 shadow-[4px_0_24px_-4px_rgba(15,23,42,0.08)]"
              >
                {/* Sidebar Navigation Groups (No grey scrollbar) */}
                <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  {activeSidebarGroups.map((group) => (
                    <div key={group.title} className="space-y-1">
                      <div className="px-3 pb-1 text-[11px] font-bold tracking-wider uppercase text-slate-400">
                        {group.title}
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isSpinning = item.icon === Loader2;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              id={item.id}
                              disabled={item.disabled}
                              onClick={item.onClick}
                              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-colors duration-150 text-left ${
                                item.disabled
                                  ? 'opacity-60 cursor-wait text-slate-500 bg-slate-50'
                                  : item.isActive
                                    ? 'bg-slate-900 text-white shadow-xs cursor-pointer'
                                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 cursor-pointer'
                              }`}
                            >
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  isSpinning ? 'animate-spin ' : ''
                                }${
                                  item.isActive ? 'text-white' : 'text-slate-500'
                                }`}
                              />
                              <span className="truncate whitespace-nowrap flex-1">{item.label}</span>
                              {item.badge && (
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider leading-none ${
                                    item.isActive
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[#10243e] text-white'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </nav>

                {/* Sidebar Action Footer (No account info box) */}
                <div className="shrink-0 border-t border-slate-200 bg-slate-50/60 p-3">
                  {isSuperAdminOnly ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSidebarOpen(false);
                          onViewChange('home');
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span>Beranda</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSidebarOpen(false);
                          window.dispatchEvent(new CustomEvent('admin-logout'));
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <LogOut className="h-3.5 w-3.5 shrink-0" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  ) : viewAsSlot ? (
                    <button
                      type="button"
                      onClick={() => {
                        setViewAsShpSlot(null);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="h-3.5 w-3.5 shrink-0" />
                      <span>Kembali ke Super Admin</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarOpen(false);
                        window.dispatchEvent(new CustomEvent('adminshp-logout'));
                      }}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="h-3.5 w-3.5 shrink-0" />
                      <span>Keluar</span>
                    </button>
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </>
      )}
    </>
  );
}
