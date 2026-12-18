/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, X, ShieldCheck } from 'lucide-react';
import type { Language } from '../types';

export type TestimonialCategory = 'all' | 'takedown' | 'reviews' | 'corporate';

export interface TestimonialItem {
  id: string;
  image: string;
  category: Exclude<TestimonialCategory, 'all'>;
  alt: string;
}

export const CURATED_TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'testi-06',
    image: '/assets/testimonials/testi-06-1gmtK9nC.jpg',
    category: 'takedown',
    alt: 'Testimoni klien layanan takedown GM Agency',
  },
  {
    id: 'testi-68',
    image: '/assets/testimonials/testi-68-1C76e7pB.jpg',
    category: 'corporate',
    alt: 'Bukti pengerjaan proyek korporasi GM Agency',
  },
  {
    id: 'testi-50',
    image: '/assets/testimonials/testi-50-1uSitFCy.png',
    category: 'reviews',
    alt: 'Hasil ulasan Google Maps GM Agency',
  },
  {
    id: 'testi-05',
    image: '/assets/testimonials/testi-05-15epPDKM.jpg',
    category: 'takedown',
    alt: 'Konfirmasi keberhasilan takedown akun klien',
  },
  {
    id: 'testi-57',
    image: '/assets/testimonials/testi-57-1_-jZaeC.jpg',
    category: 'corporate',
    alt: 'Dokumentasi transaksi klien enterprise GM Agency',
  },
  {
    id: 'testi-12',
    image: '/assets/testimonials/testi-12-1X5O4Se4.png',
    category: 'reviews',
    alt: 'Testimoni klien layanan ulasan klinik Google Maps',
  },
  {
    id: 'testi-02',
    image: '/assets/testimonials/testi-02-1zhGHmK3.jpg',
    category: 'takedown',
    alt: 'Ulasan puas klien takedown sosial media',
  },
  {
    id: 'testi-62',
    image: '/assets/testimonials/testi-62-1M_2S9Fv.jpg',
    category: 'reviews',
    alt: 'Bukti ulasan Google Play Store GM Agency',
  },
  {
    id: 'testi-03',
    image: '/assets/testimonials/testi-03-1cr-aqk6.jpg',
    category: 'takedown',
    alt: 'Testimoni penyelesaian report akun GM Agency',
  },
  {
    id: 'testi-66',
    image: '/assets/testimonials/testi-66-1eC3RsQU.jpg',
    category: 'corporate',
    alt: 'Bukti kampanye voting klien GM Agency',
  },
  {
    id: 'testi-22',
    image: '/assets/testimonials/testi-22-1_E12jOO.png',
    category: 'reviews',
    alt: 'Testimoni repeat order klien F&B Google Maps',
  },
  {
    id: 'testi-40',
    image: '/assets/testimonials/testi-40-1PFnkSJg.png',
    category: 'corporate',
    alt: 'Percakapan klien langganan harian GM Agency',
  },
  {
    id: 'testi-01',
    image: '/assets/testimonials/testi-01-14tcYnSc.jpg',
    category: 'takedown',
    alt: 'Konfirmasi penghapusan ulasan negatif Maps',
  },
  {
    id: 'testi-52',
    image: '/assets/testimonials/testi-52-13MrJpy1.png',
    category: 'reviews',
    alt: 'Bukti ulasan klien hospitality GM Agency',
  },
  {
    id: 'testi-04',
    image: '/assets/testimonials/testi-04-12d5Qkf-.jpg',
    category: 'takedown',
    alt: 'Testimoni klien report massal GM Agency',
  },
  {
    id: 'testi-30',
    image: '/assets/testimonials/testi-30-1FuLYH7E.png',
    category: 'reviews',
    alt: 'Testimoni repeat order ulasan Tripadvisor',
  },
  {
    id: 'testi-16',
    image: '/assets/testimonials/testi-16-11qqMXDc.png',
    category: 'corporate',
    alt: 'Bukti konfirmasi order klien GM Agency',
  },
  {
    id: 'testi-10',
    image: '/assets/testimonials/testi-10-1l8dlOq9.png',
    category: 'reviews',
    alt: 'Laporan hasil ulasan toko ritel GM Agency',
  },
  {
    id: 'testi-34',
    image: '/assets/testimonials/testi-34-1kYGP-Hm.png',
    category: 'reviews',
    alt: 'Testimoni klien optimasi Google Maps Jakarta',
  },
  {
    id: 'testi-56',
    image: '/assets/testimonials/testi-56-1fXE8NQA.png',
    category: 'corporate',
    alt: 'Rekap pengerjaan klien perhotelan GM Agency',
  },
];

interface TestimonialsCarouselProps {
  currentLang: Language;
  theme?: 'light' | 'dark';
}

export default function TestimonialsCarousel({
  currentLang,
  theme = 'dark',
}: TestimonialsCarouselProps) {
  const isDark = theme === 'dark';
  const prefersReducedMotion = useReducedMotion();

  const [category, setCategory] = useState<TestimonialCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxItem, setLightboxItem] = useState<TestimonialItem | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [isHovered, setIsHovered] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);

  const filteredItems = React.useMemo(() => {
    if (category === 'all') return CURATED_TESTIMONIALS;
    return CURATED_TESTIMONIALS.filter((item) => item.category === category);
  }, [category]);

  const total = filteredItems.length;
  const safeIndex = total > 0 ? Math.min(activeIndex, total - 1) : 0;

  const scrollToSlide = useCallback(
    (index: number) => {
      const container = trackRef.current;
      if (!container || total === 0) return;
      const wrapped = ((index % total) + total) % total;
      const slide = container.querySelector<HTMLElement>(`[data-slide-idx="${wrapped}"]`);
      if (slide) {
        const edgeInset = window.innerWidth >= 640 ? 28 : 16;
        container.scrollTo({
          left: Math.max(0, slide.offsetLeft - edgeInset),
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      }
      setActiveIndex(wrapped);
    },
    [total, prefersReducedMotion]
  );

  const handleCategoryChange = (next: TestimonialCategory) => {
    setCategory(next);
    setActiveIndex(0);
    if (trackRef.current) {
      trackRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  };

  const handleTrackScroll = () => {
    const container = trackRef.current;
    if (!container) return;
    const slides = Array.from(container.querySelectorAll<HTMLElement>('[data-slide-idx]'));
    if (slides.length === 0) return;
    const currentLeft = container.scrollLeft;
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < slides.length; i++) {
      const dist = Math.abs(slides[i].offsetLeft - currentLeft);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }
    if (closestIdx !== activeIndex) {
      setActiveIndex(closestIdx);
    }
  };

  // Gentle auto-advance every 4.5s when idle
  useEffect(() => {
    if (isHovered || lightboxItem || prefersReducedMotion || total <= 1) return;
    const timer = setInterval(() => {
      const container = trackRef.current;
      if (!container) return;
      const atEnd =
        container.scrollLeft + container.clientWidth >= container.scrollWidth - 24;
      if (atEnd) {
        scrollToSlide(0);
      } else {
        scrollToSlide(safeIndex + 1);
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [isHovered, lightboxItem, prefersReducedMotion, total, safeIndex, scrollToSlide]);

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxItem(null);
      } else if (e.key === 'ArrowRight') {
        const idx = filteredItems.findIndex((x) => x.id === lightboxItem.id);
        if (idx !== -1) {
          const next = (idx + 1) % filteredItems.length;
          setLightboxItem(filteredItems[next]);
          scrollToSlide(next);
        }
      } else if (e.key === 'ArrowLeft') {
        const idx = filteredItems.findIndex((x) => x.id === lightboxItem.id);
        if (idx !== -1) {
          const prev = (idx - 1 + filteredItems.length) % filteredItems.length;
          setLightboxItem(filteredItems[prev]);
          scrollToSlide(prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem, filteredItems, scrollToSlide]);

  const filterTabs: { id: TestimonialCategory; label: string }[] = [
    { id: 'all', label: currentLang === 'id' ? 'Semua' : 'All' },
    { id: 'takedown', label: 'Takedown' },
    { id: 'reviews', label: 'Maps & App' },
    { id: 'corporate', label: currentLang === 'id' ? 'Korporasi' : 'Enterprise' },
  ];

  return (
    <section
      id="landing-testimonials"
      aria-labelledby="testimonials-heading"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`scroll-mt-16 border-t py-16 sm:py-24 transition-colors duration-300 ${
        isDark
          ? 'bg-[#070b19] border-slate-800/80 text-white'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Clean Minimal Section Header */}
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-500">
              {currentLang === 'id' ? 'Testimoni Klien' : 'Client Testimonials'}
            </p>
            <h2
              id="testimonials-heading"
              className={`text-2xl sm:text-4xl font-extrabold tracking-tight [text-wrap:balance] ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              {currentLang === 'id'
                ? 'Apa Kata Klien Kami'
                : 'Trusted by Our Clients'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-between md:justify-end gap-5">
            <nav
              aria-label={currentLang === 'id' ? 'Filter kategori testimoni' : 'Filter testimonials'}
              className="flex items-center gap-5 overflow-x-auto no-scrollbar"
            >
              {filterTabs.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleCategoryChange(tab.id)}
                    className={`relative pb-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      active
                        ? isDark
                          ? 'text-white'
                          : 'text-slate-900'
                        : isDark
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-blue-600"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollToSlide(safeIndex - 1)}
                aria-label={currentLang === 'id' ? 'Sebelumnya' : 'Previous'}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/70 text-slate-200 hover:bg-slate-800 hover:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSlide(safeIndex + 1)}
                aria-label={currentLang === 'id' ? 'Berikutnya' : 'Next'}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/70 text-slate-200 hover:bg-slate-800 hover:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Pure Screenshot Gallery Slider with Left & Right Glassmorphism Blur Edges */}
        <div className="relative mt-8">
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            className="flex items-center gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory no-scrollbar py-2 px-4 sm:px-7"
          >
            {filteredItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                data-slide-idx={idx}
                onClick={() => {
                  setActiveIndex(idx);
                  setLightboxItem(item);
                }}
                aria-label={item.alt}
                className={`group relative flex-none h-[380px] sm:h-[430px] snap-start rounded-xl border overflow-hidden transition-transform duration-200 hover:-translate-y-1 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isDark
                    ? 'border-slate-800 bg-slate-950 hover:border-slate-600'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-400 shadow-sm'
                }`}
              >
                {brokenIds[item.id] ? (
                  <div
                    className={`flex h-full w-[220px] flex-col items-center justify-center p-6 text-center ${
                      isDark ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <ShieldCheck className="mb-2 h-6 w-6 text-blue-500" />
                    <span className="text-xs font-medium">{item.alt}</span>
                  </div>
                ) : (
                  <img
                    src={item.image}
                    alt={item.alt}
                    referrerPolicy="no-referrer"
                    loading={idx < 5 ? 'eager' : 'lazy'}
                    onError={() =>
                      setBrokenIds((m) => ({ ...m, [item.id]: true }))
                    }
                    className="h-full w-auto max-w-none block object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                  />
                )}
              </button>
            ))}
          </div>

          {/* Left Glassmorphism Frosted Blur Edge */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-10 sm:w-24 backdrop-blur-md ${
              isDark
                ? 'bg-gradient-to-r from-[#070b19]/85 via-slate-900/35 to-transparent'
                : 'bg-gradient-to-r from-white/85 via-slate-100/35 to-transparent'
            }`}
            style={{
              WebkitMaskImage:
                'linear-gradient(to right, black 0%, rgba(0,0,0,0.75) 45%, transparent 100%)',
              maskImage:
                'linear-gradient(to right, black 0%, rgba(0,0,0,0.75) 45%, transparent 100%)',
            }}
          />

          {/* Right Glassmorphism Frosted Blur Edge */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-12 sm:w-28 backdrop-blur-md ${
              isDark
                ? 'bg-gradient-to-l from-[#070b19]/90 via-slate-900/40 to-transparent'
                : 'bg-gradient-to-l from-white/90 via-slate-100/40 to-transparent'
            }`}
            style={{
              WebkitMaskImage:
                'linear-gradient(to left, black 0%, rgba(0,0,0,0.75) 45%, transparent 100%)',
              maskImage:
                'linear-gradient(to left, black 0%, rgba(0,0,0,0.75) 45%, transparent 100%)',
            }}
          />
        </div>

        {/* Minimal Hairline Progress Bar */}
        <div
          className={`mt-6 h-[2px] w-full overflow-hidden ${
            isDark ? 'bg-slate-800/80' : 'bg-slate-200'
          }`}
        >
          <div
            className="h-full bg-blue-600 transition-transform duration-300 origin-left"
            style={{
              transform: `scaleX(${(safeIndex + 1) / Math.max(1, total)})`,
            }}
          />
        </div>
      </div>

      {/* Clean Full-Resolution Image Lightbox */}
      <AnimatePresence>
        {lightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setLightboxItem(null)}
            role="dialog"
            aria-modal="true"
            aria-label={lightboxItem.alt}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4 sm:p-8"
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label={currentLang === 'id' ? 'Tutup' : 'Close'}
              className="fixed top-4 right-4 sm:top-6 sm:right-6 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const idx = filteredItems.findIndex((x) => x.id === lightboxItem.id);
                if (idx !== -1 && filteredItems.length > 0) {
                  const prev = (idx - 1 + filteredItems.length) % filteredItems.length;
                  setLightboxItem(filteredItems[prev]);
                  scrollToSlide(prev);
                }
              }}
              aria-label={currentLang === 'id' ? 'Sebelumnya' : 'Previous'}
              className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative flex items-center justify-center"
            >
              {brokenIds[lightboxItem.id] ? (
                <div className="flex h-72 w-72 flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-slate-300">
                  <ShieldCheck className="mb-2 h-8 w-8 text-blue-500" />
                  <p className="text-sm font-medium">{lightboxItem.alt}</p>
                </div>
              ) : (
                <img
                  src={lightboxItem.image}
                  alt={lightboxItem.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenIds((m) => ({ ...m, [lightboxItem.id]: true }))
                  }
                  className="max-h-[86vh] max-w-[82vw] sm:max-w-[75vw] w-auto rounded-xl object-contain shadow-2xl"
                />
              )}
            </motion.div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const idx = filteredItems.findIndex((x) => x.id === lightboxItem.id);
                if (idx !== -1 && filteredItems.length > 0) {
                  const next = (idx + 1) % filteredItems.length;
                  setLightboxItem(filteredItems[next]);
                  scrollToSlide(next);
                }
              }}
              aria-label={currentLang === 'id' ? 'Berikutnya' : 'Next'}
              className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
