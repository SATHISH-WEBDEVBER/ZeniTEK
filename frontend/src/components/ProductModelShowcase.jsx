import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, ArrowRight, MessageSquareQuote,
  Box, Warehouse, Sun, SatelliteDish, ShowerHead, FlaskConical, Axe
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import useAutoplay from '../motion/useAutoplay';
import { prefersReducedMotion } from '../motion/core';

// Home: 7 product models across 4 categories, each with exactly 2 photos (14 images total).
// Realistic carousel track: when advancing, center moves to left, right moves to center,
// and next slides in from the right over 1.5 s.
const MODELS = [
  {
    id: 'box-solar-dryer',
    categoryKey: 'showcase_catDryers',
    nameKey: 'showcase_boxName',
    modelCode: 'SUNDRY 6 · 12 · 50',
    shortSummary: '2.5–35 kg/batch · 6 / 12 / 50 sq.ft · SS304 Trays',
    icon: Box,
    path: '/solar-dryer-models/sundry-50',
    quoteLabel: 'Box Solar Dryer (SUNDRY 6 / 12 / 50 sq.ft)',
    photos: [
      { src: '/images/products/solar-dryer/dryer-50/dryer-50-01.webp', position: '50% 50%' },
      { src: '/images/products/solar-dryer/dryer-6/dryer-6-01.webp', position: '50% 50%' },
    ],
  },
  {
    id: 'tunnel-solar-dryer',
    categoryKey: 'showcase_catDryers',
    nameKey: 'showcase_tunnelName',
    modelCode: 'D1210 · H2008 · P1709',
    shortSummary: '60–2,500+ kg/batch · 150–1,000 sq.ft · Walk-In Tunnel',
    icon: Warehouse,
    path: '/solar-dryer-models/soldry-1210-150',
    quoteLabel: 'Tunnel Solar Dryer (150 to 1,000 sq.ft)',
    photos: [
      { src: '/images/products/solar-dryer/tunnel-d1210-150/tunnel-d1210-150-01.webp', position: '50% 50%' },
      { src: '/images/products/solar-dryer/tunnel-d1210-300/tunnel-d1210-300-01.webp', position: '50% 50%' },
    ],
  },
  {
    id: 'parabolic-trough',
    categoryKey: 'showcase_catThermal',
    nameKey: 'cat_ptc',
    modelCode: 'PTC Series',
    shortSummary: '1,000 L/day Boiling Water · Up to 250°C · Single-Axis',
    icon: Sun,
    path: '/solar-thermal-system/parabolic-trough-collector',
    quoteLabel: 'Parabolic Trough Collector (Solar Thermal)',
    photos: [
      { src: '/images/products/solar-thermal/parabolic-trough/parabolic-trough-12.webp', position: '50% 50%' },
      { src: '/images/products/solar-thermal/parabolic-trough/parabolic-trough-01.webp', position: '50% 50%' },
    ],
  },
  {
    id: 'scheffler-dish',
    categoryKey: 'showcase_catThermal',
    nameKey: 'cat_scheffler',
    modelCode: '2.7 – 16 sq.m',
    shortSummary: 'Steam & Process Heat · Up to 400°C · Dual-Axis',
    icon: SatelliteDish,
    path: '/solar-thermal-system/scheffler-dish',
    quoteLabel: 'Scheffler Dish (Solar Thermal)',
    photos: [
      { src: '/images/products/solar-thermal/scheffler-dish/scheffler-dish-01.webp', position: '50% 50%' },
      { src: '/images/products/solar-thermal/scheffler-dish/scheffler-dish-02.webp', position: '50% 50%' },
    ],
  },
  {
    id: 'solar-water-heater',
    categoryKey: 'showcase_catWaterHeater',
    nameKey: 'cat_swh',
    modelCode: 'ETC System',
    shortSummary: '100–5,000+ LPD · 60°C – 80°C · Evacuated Tube',
    icon: ShowerHead,
    path: '/solar-water-heater',
    quoteLabel: 'Solar Water Heater (ETC System)',
    photos: [
      { src: '/images/home-hero/service-water-heater.webp', position: '68% 50%' },
      { src: '/images/products/solar-water-heater/solar-water-heater/solar-water-heater-01.webp', position: '50% 35%' },
    ],
  },
  {
    id: 'pv-laboratory',
    categoryKey: 'showcase_catRnd',
    nameKey: 'cat_pvLab',
    modelCode: 'IEC Test Rigs',
    shortSummary: '3 Lab Configurations · Flexible PV · 6+ Universities',
    icon: FlaskConical,
    path: '/research-and-development/pv-laboratory',
    quoteLabel: 'PV Laboratory Test Rigs (R&D)',
    photos: [
      { src: '/images/products/research-and-development/pv-bending-test/pv-bending-test-01.webp', position: '50% 50%' },
      { src: '/images/products/research-and-development/pv-visual-inspection/pv-visual-inspection-01.webp', position: '50% 50%' },
    ],
  },
  {
    id: 'log-splitter',
    categoryKey: 'showcase_catRnd',
    nameKey: 'showcase_logSplitterName',
    modelCode: 'Hydraulic Splitter',
    shortSummary: 'Heavy-Duty Hydraulic · High-Torque · Mobile Frame',
    icon: Axe,
    path: '/research-and-development/wood-log-splitter',
    quoteLabel: 'Wood Log Splitter (R&D)',
    photos: [
      { src: '/images/products/research-and-development/log-splitter/log-splitter-01.webp', position: '50% 50%' },
      { src: '/images/products/research-and-development/log-splitter/log-splitter-02.webp', position: '50% 50%' },
    ],
  },
];

const INTERVAL = 6500;
const SLIDE_DURATION = 1.5;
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

  // Switch between the active card's 2 photos halfway through its display window
  useEffect(() => {
    setPhotoIdx(0);
    if (!running) return undefined;
    const timer = setTimeout(() => setPhotoIdx(1), INTERVAL / 2);
    return () => clearTimeout(timer);
  }, [active, running]);

  const current = MODELS[active];

  const getSlotStyle = (offset) => {
    if (isMobile) {
      if (offset === 0) return { left: '50%', width: '100%', height: 430, opacity: 1, zIndex: 20, scale: 1 };
      if (offset === -1) return { left: '-55%', width: '90%', height: 390, opacity: 0, zIndex: 10, scale: 0.94 };
      if (offset === 1) return { left: '155%', width: '90%', height: 390, opacity: 0, zIndex: 10, scale: 0.94 };
      return { left: offset < 0 ? '-150%' : '250%', width: '90%', height: 390, opacity: 0, zIndex: 1, scale: 0.9 };
    }

    if (offset === 0) return { left: '50%', width: '58%', height: 500, opacity: 1, zIndex: 20, scale: 1 };
    if (offset === -1) return { left: '10.5%', width: '16%', height: 430, opacity: 0.92, zIndex: 10, scale: 1 };
    if (offset === 1) return { left: '89.5%', width: '16%', height: 430, opacity: 0.92, zIndex: 10, scale: 1 };
    if (offset === -2) return { left: '-14%', width: '16%', height: 400, opacity: 0, zIndex: 5, scale: 0.96 };
    if (offset === 2) return { left: '114%', width: '16%', height: 400, opacity: 0, zIndex: 5, scale: 0.96 };
    return { left: offset < 0 ? '-38%' : '138%', width: '16%', height: 400, opacity: 0, zIndex: 1, scale: 0.94 };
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

      <div ref={ref} {...pauseProps} data-reveal="block" className="relative w-full overflow-hidden px-3 sm:px-6 lg:px-8 py-2">
        {/* Carousel stage: cards physically glide left/center/right over 1.5s */}
        <div className="relative w-full h-[450px] md:h-[520px] max-w-[1600px] mx-auto overflow-hidden">
          {MODELS.map((m, idx) => {
            let offset = idx - active;
            if (offset > total / 2) offset -= total;
            if (offset < -total / 2) offset += total;

            const isCenter = offset === 0;
            const isLeft = offset === -1;
            const isRight = offset === 1;
            const isVisible = Math.abs(offset) <= 1;
            const isFarWrap = Math.abs(offset) >= 3;
            const slot = getSlotStyle(offset);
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
                  opacity: slot.opacity,
                  scale: slot.scale,
                  zIndex: slot.zIndex,
                }}
                transition={
                  REDUCED_MOTION || isFarWrap
                    ? { duration: 0 }
                    : { duration: SLIDE_DURATION, ease: [0.22, 1, 0.36, 1] }
                }
                style={{
                  position: 'absolute',
                  top: '50%',
                  x: '-50%',
                  y: '-50%',
                  maxWidth: isCenter && !isMobile ? 980 : undefined,
                  pointerEvents: isVisible ? 'auto' : 'none',
                }}
                onClick={() => {
                  if (isLeft || isRight) go(idx);
                }}
                role={isCenter ? 'group' : undefined}
                aria-roledescription={isCenter ? 'slide' : undefined}
                aria-hidden={!isVisible ? true : undefined}
                className={`rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl ${
                  isCenter
                    ? 'flex flex-col ring-1 ring-slate-200 bg-white'
                    : 'bg-slate-800 cursor-pointer group'
                }`}
              >
                {/* Image container: ONLY this card's 2 photos */}
                <div className={`relative w-full overflow-hidden bg-slate-900 ${isCenter ? 'flex-1' : 'h-full'}`}>
                  {m.photos.map((ph, pIdx) => {
                    const showPhoto = isCenter ? pIdx === photoIdx : pIdx === 0;
                    if (!isCenter && pIdx !== 0) return null;
                    return (
                      <img
                        key={`${m.id}-photo-${pIdx}`}
                        src={ph.src}
                        alt={isCenter && showPhoto ? modelName : ''}
                        aria-hidden={!(isCenter && showPhoto) ? true : undefined}
                        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
                          showPhoto ? 'opacity-100' : 'opacity-0'
                        } ${!isCenter ? 'group-hover:scale-105 transition-transform duration-700' : ''}`}
                        style={{ objectPosition: ph.position || '50% 50%' }}
                      />
                    );
                  })}

                  {/* Top subtle gradient for badge readability */}
                  <div className={`absolute inset-0 pointer-events-none ${
                    isCenter
                      ? 'bg-gradient-to-b from-black/40 via-transparent to-transparent'
                      : 'bg-gradient-to-t from-black/80 via-black/20 to-black/30'
                  }`} />

                  {/* Category pill */}
                  <div className={`absolute z-10 pointer-events-none ${
                    isCenter ? 'top-4 left-4 sm:top-5 sm:left-6' : 'top-4 inset-x-4'
                  }`}>
                    {isCenter ? (
                      <span className="inline-flex items-center gap-2 rounded-full bg-black/55 backdrop-blur-sm ring-1 ring-white/30 px-3 py-1 text-xs sm:text-sm font-bold uppercase tracking-wider text-white">
                        <GroupIcon className="w-4 h-4 text-[#5ED16F] shrink-0" />
                        {t(m.categoryKey)}
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-white drop-shadow leading-snug block">
                        {t(m.categoryKey)}
                      </span>
                    )}
                  </div>

                  {/* Center card: 2-photo toggle dots */}
                  {isCenter && (
                    <div className="absolute top-4 right-4 sm:top-5 sm:right-6 z-10 flex items-center gap-1.5 bg-black/55 backdrop-blur-sm rounded-full px-2.5 py-1 ring-1 ring-white/25">
                      {m.photos.map((_, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setPhotoIdx(pIdx); }}
                          aria-label={`Photo ${pIdx + 1} of 2`}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            pIdx === photoIdx ? 'w-5 bg-[#5ED16F]' : 'w-2 bg-white/50 hover:bg-white/80'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Side peek cards: bottom title & navigation arrow */}
                  {!isCenter && (
                    <>
                      <div className="absolute bottom-5 inset-x-4 text-base lg:text-lg font-black text-white drop-shadow leading-tight">
                        {modelName}
                      </div>
                      {(isLeft || isRight) && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); go(idx); }}
                          aria-label={isLeft ? t('common_prevProduct') : t('common_nextProduct')}
                          className={`hidden md:flex absolute ${isLeft ? 'right-4 lg:right-5' : 'left-4 lg:left-5'} top-1/2 -translate-y-1/2 z-30 w-11 h-11 lg:w-12 lg:h-12 rounded-xl bg-white hover:bg-slate-100 text-slate-900 shadow-2xl items-center justify-center transition-transform active:scale-90 cursor-pointer`}
                        >
                          {isLeft ? <ChevronLeft className="w-6 h-6" /> : <ChevronRight className="w-6 h-6" />}
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Center card: neat compact info bar below image (never hides the photo) */}
                {isCenter && (
                  <div className="relative px-5 py-4 sm:px-7 sm:py-5 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 border-t border-slate-100 shrink-0">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xl sm:text-2xl font-black tracking-tight text-[#123B92] leading-tight">
                          {modelName}
                        </h3>
                        {m.modelCode && (
                          <span className="text-xs font-bold text-[#002DC2] bg-[#F0F4FD] border border-[#002DC2]/20 px-2.5 py-0.5 rounded-full">
                            {m.modelCode}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 font-semibold truncate">
                        {m.shortSummary}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenQuoteModal && onOpenQuoteModal({ capacityNeeded: m.quoteLabel })}
                        className="btn-fx inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:px-5 sm:py-3 bg-[#002DC2] hover:bg-[#123B92] text-white font-bold text-xs sm:text-sm rounded-xl shadow-md cursor-pointer whitespace-nowrap"
                      >
                        <MessageSquareQuote className="hidden sm:block w-4 h-4 shrink-0" />
                        {t('common_showcase_getQuote')}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(m.path)}
                        className="btn-fx inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:px-5 sm:py-3 bg-slate-100 hover:bg-slate-200 text-[#123B92] font-bold text-xs sm:text-sm rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        {t('common_showcase_learnMore')}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Progress bar at the bottom of the active card */}
                {isCenter && running && (
                  <div className="absolute bottom-0 inset-x-0 h-1 bg-slate-200 z-20 overflow-hidden">
                    <div
                      key={active}
                      className="hero-progress h-full bg-gradient-to-r from-[#002DC2] to-[#23AC39]"
                      style={{ '--hero-interval': `${INTERVAL}ms` }}
                    />
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* one dot per model; on phones (no side cards) with the arrows beside them */}
        <div className="flex items-center justify-center gap-0.5 sm:gap-1 pt-5">
          <button
            type="button"
            onClick={() => go(active - 1)}
            aria-label={t('common_prevProduct')}
            className="md:hidden mr-2 w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-900 shadow-md flex items-center justify-center cursor-pointer"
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
              <span className={`block h-2 rounded-full transition-colors duration-300 ${
                active === idx ? 'w-8 bg-slate-900' : 'w-2 bg-slate-300 group-hover:bg-slate-500'
              }`} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => go(active + 1)}
            aria-label={t('common_nextProduct')}
            className="md:hidden ml-2 w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-900 shadow-md flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
