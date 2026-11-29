import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, ArrowRight, MessageSquareQuote,
  Box, Warehouse, Sun, SatelliteDish, ShowerHead, FlaskConical, Axe
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import useAutoplay from '../motion/useAutoplay';
import { prefersReducedMotion } from '../motion/core';

// Center-focused horizontal carousel: 7 products across 4 categories, 2 images per product (14 total).
// Displays 3 cards simultaneously on desktop/tablet (1 active center + 2 side previews), auto-slides
// every 4.5s with pause-on-hover and touch swipe support.
const MODELS = [
  {
    id: 'box-solar-dryer',
    categoryKey: 'showcase_catDryers',
    nameKey: 'showcase_boxName',
    modelCode: 'SUNDRY 6 · 12 · 50',
    descKey: 'showcase_boxDesc',
    icon: Box,
    path: '/solar-dryer-models/sundry-50',
    quoteLabel: 'Box Solar Dryer (SUNDRY 6 / 12 / 50 sq.ft)',
    photos: [
      { src: '/images/products/solar-dryer/dryer-50/dryer-50-01.webp', position: '50% 50%' },
      { src: '/images/products/solar-dryer/dryer-6/dryer-6-01.webp', position: '50% 50%' },
    ],
    facts: [
      { value: '2.5–35 kg', labelKey: 'hero_perBatch' },
      { value: '6 / 12 / 50 sq.ft', labelKey: 'hero_floorArea' },
      { value: 'SS304 Trays', labelKey: 'showcase_lblBuild' },
    ],
  },
  {
    id: 'tunnel-solar-dryer',
    categoryKey: 'showcase_catDryers',
    nameKey: 'showcase_tunnelName',
    modelCode: 'D1210 · H2008 · P1709 · H2830',
    descKey: 'showcase_tunnelDesc',
    icon: Warehouse,
    path: '/solar-dryer-models/soldry-1210-150',
    quoteLabel: 'D-Shape Solar Dryer (150 to 1,000 sq.ft)',
    photos: [
      { src: '/images/products/solar-dryer/tunnel-d1210-150/tunnel-d1210-150-01.webp', position: '50% 50%' },
      { src: '/images/products/solar-dryer/tunnel-d1210-300/tunnel-d1210-300-01.webp', position: '50% 50%' },
    ],
    facts: [
      { value: '60–2,500+ kg', labelKey: 'hero_perBatch' },
      { value: '150–1,000 sq.ft', labelKey: 'hero_floorArea' },
      { value: '6–8 Months', labelKey: 'sections_payback' },
    ],
  },
  {
    id: 'parabolic-trough',
    categoryKey: 'showcase_catThermal',
    nameKey: 'cat_ptc',
    modelCode: 'PTC Series',
    descKey: 'showcase_ptcDesc',
    icon: Sun,
    path: '/solar-thermal-system/parabolic-trough-collector',
    quoteLabel: 'Parabolic Trough Collector (Solar Thermal)',
    photos: [
      { src: '/images/products/solar-thermal/parabolic-trough/parabolic-trough-12.webp', position: '50% 50%' },
      { src: '/images/products/solar-thermal/parabolic-trough/parabolic-trough-01.webp', position: '50% 50%' },
    ],
    facts: [
      { value: '1,000 L/day', labelKey: 'showcase_lblOutput' },
      { value: 'Up to 250°C', labelKey: 'showcase_lblTemp' },
      { value: 'Single-Axis', labelKey: 'showcase_lblTracking' },
    ],
  },
  {
    id: 'scheffler-dish',
    categoryKey: 'showcase_catThermal',
    nameKey: 'cat_scheffler',
    modelCode: '2.7 – 16 sq.m',
    descKey: 'showcase_schDesc',
    icon: SatelliteDish,
    path: '/solar-thermal-system/scheffler-dish',
    quoteLabel: 'Scheffler Dish (Solar Thermal)',
    photos: [
      { src: '/images/products/solar-thermal/scheffler-dish/scheffler-dish-01.webp', position: '50% 50%' },
      { src: '/images/products/solar-thermal/scheffler-dish/scheffler-dish-02.webp', position: '50% 50%' },
    ],
    facts: [
      { value: 'Steam & Heat', labelKey: 'showcase_lblOutput' },
      { value: 'Up to 400°C', labelKey: 'showcase_lblTemp' },
      { value: 'Dual-Axis', labelKey: 'showcase_lblTracking' },
    ],
  },
  {
    id: 'pv-laboratory',
    categoryKey: 'showcase_catRnd',
    nameKey: 'cat_pvLab',
    modelCode: 'IEC Test Rigs',
    descKey: 'showcase_pvLabDesc',
    icon: FlaskConical,
    path: '/research-and-development/pv-laboratory',
    quoteLabel: 'PV Laboratory Test Rigs (R&D)',
    photos: [
      { src: '/images/products/research-and-development/pv-bending-test/pv-bending-test-01.webp', position: '50% 50%' },
      { src: '/images/products/research-and-development/pv-visual-inspection/pv-visual-inspection-01.webp', position: '50% 50%' },
    ],
    facts: [
      { value: '3 Setups', labelKey: 'showcase_lblSetups' },
      { value: 'Flexible PV', labelKey: 'showcase_lblFocus' },
      { value: '6+ Universities', labelKey: 'showcase_lblDeployed' },
    ],
  },
  {
    id: 'parabolic-trough-manipal',
    categoryKey: 'showcase_catRnd',
    nameKey: 'cat_ptcManipal',
    modelCode: 'Manipal Univ.',
    descKey: 'showcase_ptcManipalDesc',
    icon: Sun,
    path: '/research-and-development/parabolic-trough-manipal',
    quoteLabel: 'Parabolic Trough Collector – Manipal University (R&D)',
    photos: [
      { src: '/images/products/solar-thermal/parabolic-trough/parabolic-trough-08.webp', position: '50% 50%' },
      { src: '/images/products/solar-thermal/parabolic-trough/parabolic-trough-09.webp', position: '50% 50%' },
    ],
    facts: [
      { value: 'Manipal Univ.', labelKey: 'showcase_lblDeployed' },
      { value: 'Solar Thermal', labelKey: 'showcase_lblFocus' },
      { value: 'Single-Axis', labelKey: 'showcase_lblTracking' },
    ],
  },
  {
    id: 'log-splitter',
    categoryKey: 'showcase_catRnd',
    nameKey: 'showcase_logSplitterName',
    modelCode: 'Hydraulic Splitter',
    descKey: 'showcase_logSplitterDesc',
    icon: Axe,
    path: '/research-and-development/wood-log-splitter',
    quoteLabel: 'Wood Log Splitter (R&D)',
    photos: [
      { src: '/images/products/research-and-development/log-splitter/log-splitter-01.webp', position: '50% 50%' },
      { src: '/images/products/research-and-development/log-splitter/log-splitter-02.webp', position: '50% 50%' },
    ],
    facts: [
      { value: 'Heavy-Duty', labelKey: 'showcase_lblGrade' },
      { value: 'High-Torque', labelKey: 'showcase_lblPower' },
      { value: 'Mobile Frame', labelKey: 'showcase_lblMobility' },
    ],
  },
  {
    id: 'solar-water-heater',
    categoryKey: 'showcase_catWaterHeater',
    nameKey: 'cat_swh',
    modelCode: 'ETC System',
    descKey: 'showcase_swhDesc',
    icon: ShowerHead,
    path: '/solar-water-heater',
    quoteLabel: 'Solar Water Heater (ETC System)',
    photos: [
      { src: '/images/home-hero/service-water-heater.webp', position: '68% 50%' },
      { src: '/images/products/solar-water-heater/solar-water-heater/solar-water-heater-01.webp', position: '50% 35%' },
    ],
    facts: [
      { value: '100–5,000+ LPD', labelKey: 'showcase_lblCapacity' },
      { value: '60°C – 80°C', labelKey: 'showcase_lblTemp' },
      { value: 'Evacuated Tube', labelKey: 'showcase_lblCollector' },
    ],
  },
];

const INTERVAL = 10000;
const SLIDE_DURATION = 0.75;
const REDUCED_MOTION = prefersReducedMotion();

function useIsMobile() {
  const [mobile, setMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return mobile;
}

export default function ProductModelShowcase({ onOpenQuoteModal }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const total = MODELS.length;
  const [active, setActive] = useState(0);
  const [photoIdx, setPhotoIdx] = useState(0);
  const touchStartRef = useRef(null);

  const go = (targetIndex) => {
    const next = (targetIndex + total) % total;
    if (next === active) return;
    setActive(next);
    setPhotoIdx(0);
  };

  const { ref, running, pauseProps } = useAutoplay(
    active,
    () => {
      setActive(i => (i + 1) % total);
      setPhotoIdx(0);
    },
    { interval: INTERVAL }
  );

  // Switch cleanly between the active card's 2 photos halfway through its display window
  useEffect(() => {
    setPhotoIdx(0);
    if (!running) return undefined;
    const timer = setTimeout(() => setPhotoIdx(1), Math.floor(INTERVAL / 2));
    return () => clearTimeout(timer);
  }, [active, running]);

  const handleTouchStart = (e) => {
    const touch = e.touches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches?.[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      go(dx < 0 ? active + 1 : active - 1);
    }
  };

  const current = MODELS[active];

  // 50% center card + 17% left & 17% right cards (90% height = 5% top & 5% bottom) with 25px gaps
  const getSlotLayout = (offset) => {
    if (isMobile) {
      if (offset === 0) return { left: '50%', width: '92%', height: '94%', scale: 1, opacity: 1, zIndex: 20 };
      if (offset === -1) return { left: '-55%', width: '88%', height: '85%', scale: 0.94, opacity: 0, zIndex: 10 };
      if (offset === 1) return { left: '155%', width: '88%', height: '85%', scale: 0.94, opacity: 0, zIndex: 10 };
      return { left: offset < 0 ? '-150%' : '250%', width: '88%', height: '85%', scale: 0.9, opacity: 0, zIndex: 1 };
    }

    if (offset === 0) return { left: '50%', width: '50%', height: '94%', scale: 1, opacity: 1, zIndex: 20 };
    if (offset === -1) return { left: 'calc(16.5% - 25px)', width: '17%', height: '84.6%', scale: 1, opacity: 0.92, zIndex: 10 };
    if (offset === 1) return { left: 'calc(83.5% + 25px)', width: '17%', height: '84.6%', scale: 1, opacity: 0.92, zIndex: 10 };
    if (offset === -2) return { left: 'calc(-8.5% - 50px)', width: '17%', height: '84.6%', scale: 0.94, opacity: 0, zIndex: 5 };
    if (offset === 2) return { left: 'calc(108.5% + 50px)', width: '17%', height: '84.6%', scale: 0.94, opacity: 0, zIndex: 5 };
    return { left: offset < 0 ? '-35%' : '135%', width: '17%', height: '84.6%', scale: 0.9, opacity: 0, zIndex: 1 };
  };

  return (
    <div className="w-full select-none px-0 mx-0 overflow-x-hidden">

      <div className="text-center px-4 mb-5 sm:mb-7 space-y-2.5">
        <h2 className="text-3xl sm:text-4xl font-black text-[#123B92] tracking-tight leading-tight break-words text-balance">
          {t('showcase_heading')}
        </h2>
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#F0F4FD] border border-[#002DC2]/20 text-xs sm:text-sm font-bold text-[#123B92]">
          <span>{t('showcase_counter', { n: active + 1, total })}</span>
          <span className="text-slate-300">•</span>
          <span className="text-[#002DC2]">{t(current.categoryKey)}</span>
        </div>
      </div>

      <div
        ref={ref}
        {...pauseProps}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        data-reveal="block"
        className="relative w-full overflow-hidden px-4 sm:px-6 lg:px-8 py-2"
      >
          {/* Horizontal 3-card stage: 50% center + 17% left + 17% right */}
          <div className="relative w-full h-[600px] sm:h-[625px] lg:h-[650px] max-w-[1600px] mx-auto overflow-hidden">
            {MODELS.map((m, idx) => {
              let offset = idx - active;
              if (offset > total / 2) offset -= total;
              if (offset < -total / 2) offset += total;

              if (Math.abs(offset) > 2) return null;

              const isCenter = offset === 0;
              const isLeft = offset === -1;
              const isRight = offset === 1;
              const isVisible = Math.abs(offset) <= 1;
              const slot = getSlotLayout(offset);
              const GroupIcon = m.icon;
              const modelName = t(m.nameKey);

              return (
                <motion.div
                  key={m.id}
                  initial={false}
                  animate={{
                    left: slot.left,
                    width: slot.width,
                    height: slot.height,
                    scale: slot.scale,
                    opacity: slot.opacity,
                    zIndex: slot.zIndex,
                  }}
                  transition={
                    REDUCED_MOTION
                      ? { duration: 0 }
                      : { duration: SLIDE_DURATION, ease: [0.32, 0.72, 0, 1] }
                  }
                  style={{
                    position: 'absolute',
                    top: '50%',
                    x: '-50%',
                    y: '-50%',
                    willChange: 'transform, opacity',
                    pointerEvents: isVisible ? 'auto' : 'none',
                  }}
                  onClick={() => {
                    if (isLeft || isRight) go(idx);
                  }}
                  role={isCenter ? 'group' : undefined}
                  aria-roledescription={isCenter ? 'slide' : undefined}
                  aria-hidden={!isVisible ? true : undefined}
                  className={`flex flex-col rounded-2xl sm:rounded-3xl overflow-hidden transition-shadow duration-300 ${isCenter
                      ? 'p-[3px] bg-gradient-to-r from-[#002DC2] via-[#123B92] to-[#23AC39] shadow-[0_24px_50px_-12px_rgba(18,59,146,0.28)]'
                      : 'bg-white shadow-lg ring-1 ring-slate-200/90 cursor-pointer hover:opacity-100'
                    }`}
                >
                  <div className={`relative flex-1 flex flex-col overflow-hidden bg-white ${isCenter ? 'rounded-[calc(1rem-3px)] sm:rounded-[calc(1.5rem-3px)]' : 'rounded-2xl sm:rounded-3xl'
                    }`}>
                    {/* Prominent, unobstructed product image area (full card height on 20% side cards, ~52% on 50% center card) */}
                    <div className={`relative w-full overflow-hidden bg-slate-100 ${
                      isCenter ? 'h-[260px] sm:h-[285px] lg:h-[310px] shrink-0' : 'flex-1'
                    }`}>
                    {m.photos.map((ph, pIdx) => {
                      const showPhoto = isCenter ? pIdx === photoIdx : pIdx === 0;
                      if (!isCenter && pIdx !== 0) return null;
                      return (
                        <img
                          key={`${m.id}-photo-${pIdx}`}
                          src={ph.src}
                          alt={isCenter && showPhoto ? modelName : ''}
                          aria-hidden={!(isCenter && showPhoto) ? true : undefined}
                          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${showPhoto ? 'opacity-100' : 'opacity-0'
                            }`}
                          style={{ objectPosition: ph.position || '50% 50%' }}
                        />
                      );
                    })}

                    {!isCenter && (
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/25 pointer-events-none" />
                    )}

                    {/* Category pill at top-left */}
                    <div className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 right-3.5 z-10 pointer-events-none">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 shadow-sm ring-1 ring-slate-200/80 px-2.5 py-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#123B92] max-w-full truncate">
                        <GroupIcon className="w-3.5 h-3.5 text-[#002DC2] shrink-0" />
                        <span className="truncate">{t(m.categoryKey)}</span>
                      </span>
                    </div>

                    {/* Active card: 2-photo toggle dots at top-right */}
                    {isCenter && (
                      <div className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-10 flex items-center gap-1.5 bg-white/95 shadow-sm rounded-full px-2.5 py-1.5 ring-1 ring-slate-200/80">
                        {m.photos.map((_, pIdx) => (
                          <button
                            key={pIdx}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPhotoIdx(pIdx); }}
                            aria-label={`Photo ${pIdx + 1} of 2`}
                            className={`h-2 rounded-full transition-all cursor-pointer ${pIdx === photoIdx ? 'w-5 bg-[#002DC2]' : 'w-2 bg-slate-300 hover:bg-slate-400'
                              }`}
                          />
                        ))}
                      </div>
                    )}

                    {/* Side 15% card: clean title at bottom */}
                    {!isCenter && (
                      <div className="absolute bottom-5 inset-x-4 z-10 pointer-events-none">
                        <h3 className="text-base lg:text-lg font-black text-white drop-shadow leading-tight line-clamp-2">
                          {modelName}
                        </h3>
                        {m.modelCode && (
                          <p className="text-[11px] font-bold text-[#5ED16F] mt-1 drop-shadow truncate">
                            {m.modelCode}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Clean structured information area (50% center card) */}
                  {isCenter && (
                      <div className="relative flex-1 px-5 py-3.5 sm:px-7 sm:py-4.5 pb-5 bg-white flex flex-col justify-between gap-2.5 border-t border-slate-100">
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-[#123B92] leading-snug">
                              {modelName}
                            </h3>
                            {m.modelCode && (
                              <span className="text-xs font-bold text-[#002DC2] bg-[#F0F4FD] border border-[#002DC2]/20 px-3 py-0.5 rounded-full whitespace-nowrap">
                                {m.modelCode}
                              </span>
                            )}
                          </div>

                          <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed line-clamp-2">
                            {t(m.descKey)}
                          </p>
                        </div>

                        {/* Key Specifications Strip */}
                        <dl className="grid grid-cols-3 divide-x divide-slate-200/90 bg-slate-50 rounded-xl px-2.5 py-3 border border-slate-200/70">
                          {m.facts.map((f, j) => (
                            <div key={j} className="min-w-0 flex flex-col px-2 text-center">
                              <dd className="text-sm sm:text-base font-black text-[#123B92] leading-tight truncate">
                                {f.value}
                              </dd>
                              <dt className="mt-0.5 text-[11px] sm:text-xs font-semibold text-slate-500 leading-tight truncate">
                                {t(f.labelKey)}
                              </dt>
                            </div>
                          ))}
                        </dl>

                        {/* Action buttons (interactive on center card) */}
                        <div className={`grid grid-cols-2 gap-3 pt-0.5 ${!isCenter ? 'pointer-events-none opacity-65' : ''}`}>
                          <button
                            type="button"
                            tabIndex={isCenter ? 0 : -1}
                            onClick={() => onOpenQuoteModal && onOpenQuoteModal({ capacityNeeded: m.quoteLabel })}
                            className="btn-fx inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#002DC2] hover:bg-[#123B92] text-white font-bold text-xs sm:text-sm rounded-xl shadow-md cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquareQuote className="hidden sm:block w-4 h-4 shrink-0" />
                            {t('common_showcase_getQuote')}
                          </button>
                          <button
                            type="button"
                            tabIndex={isCenter ? 0 : -1}
                            onClick={() => navigate(m.path)}
                            className="btn-fx inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#F0F4FD] hover:bg-[#E1E9FA] text-[#123B92] font-bold text-xs sm:text-sm rounded-xl border border-[#002DC2]/20 cursor-pointer whitespace-nowrap"
                          >
                            {t('common_showcase_learnMore')}
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </div>
                )}

                      {/* Progress bar at the bottom of the active card */}
                      {isCenter && running && (
                        <div className="absolute bottom-0 inset-x-0 h-1 bg-slate-100 z-20 overflow-hidden">
                          <div
                            key={active}
                            className="hero-progress h-full bg-gradient-to-r from-[#002DC2] to-[#23AC39]"
                            style={{ '--hero-interval': `${INTERVAL}ms` }}
                          />
                        </div>
                      )}
                    </div>
              </motion.div>
              );
            })}

            {/* Desktop/Tablet floating Left & Right navigation arrows with green border */}
            <button
              type="button"
              onClick={() => go(active - 1)}
              aria-label={t('common_prevProduct')}
              className="hidden md:flex absolute left-3 lg:left-6 top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-2xl bg-white hover:bg-[#F0F4FD] text-[#123B92] border-2 border-[#23AC39] hover:border-[#1A822B] shadow-xl items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => go(active + 1)}
              aria-label={t('common_nextProduct')}
              className="hidden md:flex absolute right-3 lg:right-6 top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-2xl bg-white hover:bg-[#F0F4FD] text-[#123B92] border-2 border-[#23AC39] hover:border-[#1A822B] shadow-xl items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* 7 pagination indicators + mobile prev/next buttons */}
          <div className="flex items-center justify-center gap-1 pt-5">
            <button
              type="button"
              onClick={() => go(active - 1)}
              aria-label={t('common_prevProduct')}
              className="md:hidden mr-2 w-10 h-10 rounded-xl bg-white border-2 border-[#23AC39] text-[#123B92] shadow-md flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            {MODELS.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => go(idx)}
                aria-label={t('common_goTo', { name: t(m.nameKey) })}
                aria-current={active === idx ? 'true' : undefined}
                className="group h-6 min-w-6 px-0.5 flex items-center justify-center cursor-pointer"
              >
                <span className={`block h-2 rounded-full transition-all duration-300 ${active === idx ? 'w-8 bg-[#002DC2]' : 'w-2 bg-slate-300 group-hover:bg-slate-400'
                  }`} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => go(active + 1)}
              aria-label={t('common_nextProduct')}
              className="md:hidden ml-2 w-10 h-10 rounded-xl bg-white border-2 border-[#23AC39] text-[#123B92] shadow-md flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
      );
}
