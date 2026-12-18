/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, X, ShieldCheck } from 'lucide-react';
import type { Language, TestimonialCategory, TestimonialItem } from '../types';
import {
  getLocalTestimonials,
  dbGetTestimonials,
  TESTIMONIALS_STORAGE_KEY,
} from '../lib/supabase';

export type { TestimonialCategory, TestimonialItem };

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

  const [items, setItems] = useState<TestimonialItem[]>(() => getLocalTestimonials());
  const [category, setCategory] = useState<TestimonialCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxItem, setLightboxItem] = useState<TestimonialItem | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [isHovered, setIsHovered] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    dbGetTestimonials()
      .then((remote) => {
        if (mounted && Array.isArray(remote)) {
          setItems(remote);
          setBrokenIds({});
        }
      })
      .catch(() => {});

    const handleUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<TestimonialItem[]>;
      if (Array.isArray(customEvent.detail)) {
        setItems(customEvent.detail);
      } else {
        setItems(getLocalTestimonials());
      }
      setBrokenIds({});
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === TESTIMONIALS_STORAGE_KEY) {
        setItems(getLocalTestimonials());
        setBrokenIds({});
      }
    };

    window.addEventListener('gm-testimonials-updated', handleUpdated);
    window.addEventListener('storage', handleStorage);
    return () => {
      mounted = false;
      window.removeEventListener('gm-testimonials-updated', handleUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const filteredItems = React.useMemo(() => {
    if (category === 'all') return items;
    return items.filter((item) => item.category === category);
  }, [category, items]);

  const total = filteredItems.length;
  const safeIndex = total > 0 ? Math.min(activeIndex, total - 1) : 0;

  const scrollToSlide = useCallback(
    (index: number) => {
      const container = trackRef.current;
      if (!container || total === 0) return;
      const wrapped = ((index % total) + total) % total;
      const slide = container.querySelector<HTMLElement>(`[data-slide-idx="${wrapped}"]`);
      if (slide) {
        const edgeInset = window.innerWidth >= 640 ? 56 : 28;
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
    const edgeInset = window.innerWidth >= 640 ? 56 : 28;
    const currentLeft = container.scrollLeft + edgeInset;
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
        </div>

        {/* Pure Screenshot Gallery Slider with Smooth Edge Fade & Floating Glassmorphism Controls */}
        <div className="relative mt-8">
          {filteredItems.length === 0 ? (
            <div
              className={`flex h-52 items-center justify-center rounded-xl border border-dashed text-sm ${
                isDark
                  ? 'border-slate-800 bg-slate-950/60 text-slate-400'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {currentLang === 'id'
                ? 'Belum ada foto testimoni pada kategori ini.'
                : 'No testimonial screenshots in this category yet.'}
            </div>
          ) : (
            <>
              {/* Smooth Non-Smearing Edge Dissolve Track (Sharp Cards Inside Safe Padding) */}
              <div
                ref={trackRef}
                onScroll={handleTrackScroll}
                className="flex items-center gap-4 sm:gap-5 overflow-x-auto snap-x snap-mandatory no-scrollbar py-2 px-7 sm:px-14"
                style={{
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0%, black 44px, black calc(100% - 44px), transparent 100%)',
                  maskImage:
                    'linear-gradient(to right, transparent 0%, black 44px, black calc(100% - 44px), transparent 100%)',
                }}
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

              {total > 1 && (
                <>
                  {/* Floating Glassmorphism Previous Button (Left Edge) */}
                  <button
                    type="button"
                    onClick={() => scrollToSlide(safeIndex - 1)}
                    aria-label={currentLang === 'id' ? 'Sebelumnya' : 'Previous'}
                    className={`absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isDark
                        ? 'border-white/15 bg-slate-900/70 text-slate-100 shadow-[0_8px_24px_rgba(0,0,0,0.45)] hover:bg-slate-800/85'
                        : 'border-slate-200/90 bg-white/80 text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.12)] hover:bg-white'
                    }`}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  {/* Floating Glassmorphism Next Button (Right Edge) */}
                  <button
                    type="button"
                    onClick={() => scrollToSlide(safeIndex + 1)}
                    aria-label={currentLang === 'id' ? 'Berikutnya' : 'Next'}
                    className={`absolute right-1.5 sm:right-2.5 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isDark
                        ? 'border-white/15 bg-slate-900/70 text-slate-100 shadow-[0_8px_24px_rgba(0,0,0,0.45)] hover:bg-slate-800/85'
                        : 'border-slate-200/90 bg-white/80 text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.12)] hover:bg-white'
                    }`}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </>
          )}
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
