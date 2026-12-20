import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface HeroFigurine3DProps {
  imageSrc: string;
  alt: string;
  ariaLabel?: string;
  lang?: 'ar' | 'en';
  onActivate?: () => void;
}

type ModalPresetId = 'full' | 'right' | 'left' | 'face' | 'details' | 'base';

interface ModalPreset {
  id: ModalPresetId;
  labelAr: string;
  labelEn: string;
  scale: number;
  tx: number;
  ty: number;
  rotY: number;
  rotX: number;
}

const MODAL_PRESETS: ModalPreset[] = [
  { id: 'full', labelAr: 'كامل', labelEn: 'Full', scale: 1, tx: 0, ty: 0, rotY: 0, rotX: 0 },
  { id: 'right', labelAr: 'يمين', labelEn: 'Right', scale: 1.06, tx: 0, ty: 0, rotY: 16, rotX: 2 },
  { id: 'left', labelAr: 'يسار', labelEn: 'Left', scale: 1.06, tx: 0, ty: 0, rotY: -16, rotX: 2 },
  { id: 'face', labelAr: 'الوجه', labelEn: 'Face', scale: 2.35, tx: 0, ty: 32, rotY: 0, rotX: 0 },
  { id: 'details', labelAr: 'التفاصيل', labelEn: 'Details', scale: 2.1, tx: 0, ty: 6, rotY: 0, rotX: 0 },
  { id: 'base', labelAr: 'السماعة', labelEn: 'Speaker', scale: 2.3, tx: 0, ty: -36, rotY: 0, rotX: 0 },
];

/**
 * Seamless, borderless 3D studio showcase that blends the collectible figurine
 * directly into the surrounding Light Mode hero canvas with realistic depth,
 * tilt-responsive grounded shadow, and fullscreen HD inspection.
 */
export default function HeroFigurine3D({
  imageSrc,
  alt,
  ariaLabel,
  lang = 'ar',
  onActivate,
}: HeroFigurine3DProps) {
  const isAr = lang === 'ar';
  // Studio JPGs photographed on pure white dissolve cleanly into #F7F8FA via multiply blending;
  // transparent PNGs render directly with silhouette-accurate physical drop shadows.
  const isSeamlessStudioJpg = !/\.png(\?.*)?$/i.test(imageSrc);

  const stageAreaRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const figImgRef = useRef<HTMLImageElement | null>(null);

  const [imgFailed, setImgFailed] = useState(false);
  const autoMotion = true;
  const autoMotionRef = useRef(true);

  useEffect(() => {
    setImgFailed(false);
  }, [imageSrc]);

  const pointerStateRef = useRef({
    active: false,
    dragging: false,
    startX: 0,
    startY: 0,
    baseRotY: 0,
    baseRotX: 0,
    targetRotY: 0,
    targetRotX: 0,
    currentRotY: -3.5,
    currentRotX: 1.2,
  });

  // Fullscreen HD Studio Inspector modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<ModalPresetId | null>('full');
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0, rotY: 0, rotX: 0 });
  const [modalDragging, setModalDragging] = useState(false);
  const modalDragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startTx: 0,
    startTy: 0,
    startRotY: 0,
    startRotX: 0,
  });
  const modalBoxRef = useRef<HTMLDivElement | null>(null);

  // Silky 60fps spring-damped 3D motion & grounded studio shadow parallax
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    let visible = true;

    const area = stageAreaRef.current;
    const io = area
      ? new IntersectionObserver(
          (entries) => {
            visible = entries[0]?.isIntersecting ?? true;
          },
          { threshold: 0.02 }
        )
      : null;
    if (area && io) io.observe(area);

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (visible && !document.hidden && !modalOpen) {
        const st = pointerStateRef.current;
        if (!st.active && !st.dragging) {
          if (autoMotionRef.current && !reducedMotion) {
            const t = now * 0.00068;
            st.targetRotY = Math.sin(t) * 9.5;
            st.targetRotX = Math.cos(t * 0.85) * 2.2 + 1.0;
          } else {
            st.targetRotY = 0;
            st.targetRotX = 0;
          }
        }

        const ease = 1 - Math.exp(-dt * (st.dragging ? 16 : 6.2));
        st.currentRotY += (st.targetRotY - st.currentRotY) * ease;
        st.currentRotX += (st.targetRotX - st.currentRotX) * ease;

        const rig = rigRef.current;
        if (rig) {
          rig.style.transform = `rotateX(${st.currentRotX.toFixed(2)}deg) rotateY(${st.currentRotY.toFixed(2)}deg)`;
        }

        // Grounded floor shadow shifts smoothly opposite the 3D angle for realistic physical parallax
        const shadowEl = shadowRef.current;
        if (shadowEl) {
          const shiftX = (-st.currentRotY * 1.1).toFixed(1);
          const scaleX = (1 + Math.abs(st.currentRotY) * 0.006).toFixed(3);
          shadowEl.style.transform = `translate3d(calc(-50% + ${shiftX}px), 0, 0) scaleX(${scaleX})`;
        }

        // Silhouette-accurate dynamic cast shadow for transparent PNG cutouts
        const imgEl = figImgRef.current;
        if (imgEl && !isSeamlessStudioJpg) {
          const sx = (-st.currentRotY * 0.85).toFixed(1);
          const sy = (18 + st.currentRotX * 0.65).toFixed(1);
          imgEl.style.filter = `drop-shadow(${sx}px ${sy}px 28px rgba(17, 24, 39, 0.20)) drop-shadow(0 4px 10px rgba(17, 24, 39, 0.08)) contrast(1.02) saturate(1.03)`;
        }

        // Delicate silhouette-masked satin studio sheen for PNG cutouts
        const sheen = sheenRef.current;
        if (sheen && !isSeamlessStudioJpg) {
          const pos = (50 + st.currentRotY * 2.4).toFixed(1);
          const opacity = Math.min(0.11, 0.025 + (Math.abs(st.currentRotY) / 20) * 0.075).toFixed(3);
          sheen.style.background = `linear-gradient(${108 + st.currentRotY * 1.1}deg, transparent ${Math.max(0, Number(pos) - 24)}%, rgba(255,255,255,0.62) ${pos}%, transparent ${Math.min(100, Number(pos) + 24)}%)`;
          sheen.style.opacity = opacity;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      io?.disconnect();
    };
  }, [modalOpen, isSeamlessStudioJpg]);

  const handleHeroPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const area = stageAreaRef.current;
    if (!area) return;
    const st = pointerStateRef.current;

    if (st.dragging) {
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      st.targetRotY = Math.max(-18, Math.min(18, st.baseRotY + dx * 0.2));
      st.targetRotX = Math.max(-8, Math.min(8, st.baseRotX - dy * 0.13));
      return;
    }

    if (e.pointerType === 'mouse') {
      const rect = area.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
      st.active = true;
      st.targetRotY = Math.max(-15, Math.min(15, nx * 15));
      st.targetRotX = Math.max(-6.5, Math.min(6.5, -ny * 6.5));
    }
  }, []);

  const handleHeroPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    st.dragging = true;
    st.active = true;
    st.startX = e.clientX;
    st.startY = e.clientY;
    st.baseRotY = st.currentRotY;
    st.baseRotX = st.currentRotX;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }, []);

  const handleHeroPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    st.dragging = false;
    if (e.pointerType !== 'mouse') {
      st.active = false;
    }
  }, []);

  const handleHeroPointerLeave = useCallback(() => {
    const st = pointerStateRef.current;
    st.dragging = false;
    st.active = false;
  }, []);

  // Modal actions
  const openModal = useCallback(() => {
    setActivePreset('full');
    setView({ scale: 1, tx: 0, ty: 0, rotY: 0, rotX: 0 });
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setModalDragging(false);
    modalDragRef.current.active = false;
  }, []);

  const applyPreset = useCallback((preset: ModalPreset) => {
    setActivePreset(preset.id);
    setView({
      scale: preset.scale,
      tx: preset.tx,
      ty: preset.ty,
      rotY: preset.rotY,
      rotX: preset.rotX,
    });
  }, []);

  const adjustZoom = useCallback((delta: number) => {
    setActivePreset(null);
    setView((prev) => {
      const nextScale = Math.max(1, Math.min(2.8, Number((prev.scale + delta).toFixed(2))));
      if (nextScale <= 1.02) {
        return { scale: 1, tx: 0, ty: 0, rotY: prev.rotY, rotX: prev.rotX };
      }
      const maxPan = ((nextScale - 1) / nextScale) * 48;
      return {
        ...prev,
        scale: nextScale,
        tx: Math.max(-maxPan, Math.min(maxPan, prev.tx)),
        ty: Math.max(-maxPan, Math.min(maxPan, prev.ty)),
      };
    });
  }, []);

  const handleModalWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      adjustZoom(e.deltaY < 0 ? 0.24 : -0.24);
    },
    [adjustZoom]
  );

  const handleModalPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      modalDragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTx: view.tx,
        startTy: view.ty,
        startRotY: view.rotY,
        startRotX: view.rotX,
      };
      setModalDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    [view.tx, view.ty, view.rotY, view.rotX]
  );

  const handleModalPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = modalDragRef.current;
    if (!drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setActivePreset(null);

    setView((prev) => {
      if (prev.scale > 1.15) {
        const box = modalBoxRef.current?.getBoundingClientRect();
        const refW = box ? Math.max(box.width * 0.45, 220) : 320;
        const refH = box ? Math.max(box.height * 0.82, 340) : 480;
        const maxPanX = ((prev.scale - 1) / prev.scale) * 52;
        const maxPanY = ((prev.scale - 1) / prev.scale) * 56;
        return {
          ...prev,
          tx: Math.max(-maxPanX, Math.min(maxPanX, drag.startTx + (dx / (refW * prev.scale)) * 100)),
          ty: Math.max(-maxPanY, Math.min(maxPanY, drag.startTy + (dy / (refH * prev.scale)) * 100)),
        };
      }
      return {
        ...prev,
        rotY: Math.max(-22, Math.min(22, drag.startRotY + dx * 0.14)),
        rotX: Math.max(-10, Math.min(10, drag.startRotX - dy * 0.1)),
      };
    });
  }, []);

  const handleModalPointerUp = useCallback(() => {
    modalDragRef.current.active = false;
    setModalDragging(false);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen, closeModal]);

  return (
    <div className="w-full h-full flex flex-col items-center">
      {/* Open, Borderless 3D Hero Stage — seamlessly unified with the #F7F8FA hero canvas */}
      <div
        ref={stageAreaRef}
        role="group"
        aria-label={ariaLabel || alt}
        onPointerMove={handleHeroPointerMove}
        onPointerDown={handleHeroPointerDown}
        onPointerUp={handleHeroPointerUp}
        onPointerCancel={handleHeroPointerUp}
        onPointerLeave={handleHeroPointerLeave}
        onDoubleClick={openModal}
        className={`relative w-full flex-1 min-h-0 flex items-center justify-center select-none cursor-grab active:cursor-grabbing ${
          isSeamlessStudioJpg ? 'mix-blend-multiply' : ''
        }`}
        style={{
          perspective: '1200px',
          touchAction: 'pan-y',
        }}
      >
        {/* Subtle organic atmospheric studio floor shadow directly beneath the plastic speaker base */}
        <div
          ref={shadowRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 bottom-[2.5%] w-[64%] sm:w-[58%] h-7 sm:h-10 rounded-full blur-xl transition-opacity duration-300"
          style={{
            transform: 'translate3d(-50%, 0, 0)',
            background: isSeamlessStudioJpg
              ? 'radial-gradient(ellipse at center, rgba(17, 24, 39, 0.14) 0%, rgba(236, 72, 88, 0.04) 45%, rgba(17, 24, 39, 0) 76%)'
              : 'radial-gradient(ellipse at center, rgba(17, 24, 39, 0.24) 0%, rgba(17, 24, 39, 0.09) 48%, rgba(17, 24, 39, 0) 78%)',
          }}
        />

        {/* Gentle vertical breathing float wrapper (kept separate from rAF 3D tilt) */}
        <div
          className={`relative h-full w-full flex items-center justify-center ${
            autoMotion && !modalOpen ? 'hero-3d-float' : ''
          }`}
        >
          {/* 3D Spring-Tilted Sculptural Rig */}
          <div
            ref={rigRef}
            className="relative h-full w-full flex items-center justify-center will-change-transform"
            style={{
              transformStyle: 'preserve-3d',
            }}
          >
            <div
              className="relative h-full w-full flex items-center justify-center"
              style={{
                transform: 'translateZ(20px)',
                transformStyle: 'preserve-3d',
              }}
            >
              {imgFailed ? (
                <div className="w-64 h-80 flex flex-col items-center justify-center gap-3 text-neutral-400">
                  <Sparkles className="w-8 h-8 text-[var(--brand-accent)]" strokeWidth={1.4} />
                  <span className="text-xs font-medium text-neutral-500 text-center px-4">{alt}</span>
                </div>
              ) : (
                <img
                  ref={figImgRef}
                  src={imageSrc}
                  alt={alt}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  decoding="async"
                  fetchPriority="high"
                  onError={() => setImgFailed(true)}
                  className="max-h-full max-w-full w-auto h-full object-contain block pointer-events-none select-none"
                  style={
                    isSeamlessStudioJpg
                      ? {
                          filter: 'contrast(1.03) saturate(1.04)',
                          WebkitMaskImage:
                            'radial-gradient(ellipse 92% 94% at 50% 50%, #000 84%, transparent 100%)',
                          maskImage:
                            'radial-gradient(ellipse 92% 94% at 50% 50%, #000 84%, transparent 100%)',
                        }
                      : {
                          filter:
                            'drop-shadow(0 18px 28px rgba(17, 24, 39, 0.20)) drop-shadow(0 4px 10px rgba(17, 24, 39, 0.08)) contrast(1.02) saturate(1.03)',
                        }
                  }
                />
              )}

              {/* Silhouette-masked micro satin sheen overlay for transparent PNG cutouts */}
              {!isSeamlessStudioJpg && !imgFailed && (
                <div
                  ref={sheenRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    opacity: 0.04,
                    mixBlendMode: 'soft-light',
                    WebkitMaskImage: `url("${imageSrc}")`,
                    maskImage: `url("${imageSrc}")`,
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                    WebkitMaskPosition: 'center',
                    maskPosition: 'center',
                    WebkitMaskSize: 'contain',
                    maskSize: 'contain',
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen HD Gallery Studio Inspector Modal */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? 'معاينة تفاصيل المجسم بدقة عالية' : 'HD Figurine Studio Inspector'}
            className="fixed inset-0 z-[100] bg-[#F7F8FA] text-[#111111] flex flex-col"
          >
            {/* Header bar */}
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-8 min-h-[60px] sm:h-16 py-2 bg-white border-b border-neutral-200 shrink-0 pt-safe"
            >
              <div className="min-w-0">
                <p className="font-editorial text-sm sm:text-lg font-medium tracking-[0.1em] sm:tracking-[0.12em] uppercase text-[#111111] truncate">
                  {isAr ? 'معاينة المجسم بدقة استوديو' : '2b SAYS Studio Inspector'}
                </p>
                <p className="text-[11px] text-neutral-500 truncate">
                  {isAr
                    ? 'اسحب للإمالة أو التحريك، وقرّب لمشاهدة تفاصيل الوجه والخامة والقاعدة الصوتية.'
                    : 'Drag to tilt or pan, and zoom in to inspect the sculpting, finish, and plastic speaker base.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onActivate && (
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onActivate();
                    }}
                    className="hidden sm:inline-flex items-center gap-2 min-h-[42px] px-5 rounded-none bg-[#111111] hover:bg-[#EC4858] text-white text-[11px] uppercase tracking-[0.16em] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{isAr ? 'عرض القطعة' : 'View Piece'}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label={isAr ? 'إغلاق المعاينة' : 'Close inspector'}
                  className="w-11 h-11 rounded-none bg-white border border-neutral-300 hover:border-[#111111] flex items-center justify-center text-[#111111] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Full unobstructed high-resolution stage */}
            <div
              ref={modalBoxRef}
              onWheel={handleModalWheel}
              onPointerDown={handleModalPointerDown}
              onPointerMove={handleModalPointerMove}
              onPointerUp={handleModalPointerUp}
              onPointerCancel={handleModalPointerUp}
              onDoubleClick={() =>
                view.scale > 1.2 ? applyPreset(MODAL_PRESETS[0]) : applyPreset(MODAL_PRESETS[3])
              }
              className={`relative flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center p-4 sm:p-10 select-none cursor-grab active:cursor-grabbing ${
                isSeamlessStudioJpg ? 'mix-blend-multiply' : ''
              }`}
              style={{ perspective: '1300px', touchAction: 'none' }}
            >
              <div
                className="relative h-full max-h-[76dvh] max-w-full flex items-center justify-center will-change-transform"
                style={{
                  transformStyle: 'preserve-3d',
                  transform: `scale(${view.scale}) translate(${view.tx}%, ${view.ty}%) rotateX(${view.rotX}deg) rotateY(${view.rotY}deg)`,
                  transition: modalDragging
                    ? 'none'
                    : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <img
                  src={imageSrc}
                  alt={alt}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="relative z-10 max-h-full max-w-full w-auto h-full object-contain block pointer-events-none select-none"
                  style={
                    isSeamlessStudioJpg
                      ? {
                          transform: 'translateZ(20px)',
                          filter: 'contrast(1.03) saturate(1.04)',
                        }
                      : {
                          transform: 'translateZ(20px)',
                          filter: `drop-shadow(${(-view.rotY * 0.9).toFixed(1)}px 22px 30px rgba(17, 24, 39, 0.22)) drop-shadow(0 4px 12px rgba(17, 24, 39, 0.08))`,
                        }
                  }
                />
              </div>
            </div>

            {/* Sharp architectural bottom control dock */}
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              className="relative z-10 px-3 sm:px-6 pt-3 pb-safe border-t border-neutral-200 bg-white shrink-0"
            >
              <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-2">
                <div className="inline-flex items-center border border-neutral-200 divide-x rtl:divide-x-reverse divide-neutral-200 overflow-x-auto no-scrollbar max-w-full">
                  {MODAL_PRESETS.map((preset) => {
                    const isActive = activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`min-h-[42px] px-3 sm:px-3.5 rounded-none text-[11px] uppercase tracking-[0.12em] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-[#111111] text-white'
                            : 'bg-white text-neutral-600 hover:text-[#111111] hover:bg-neutral-50'
                        }`}
                      >
                        {isAr ? preset.labelAr : preset.labelEn}
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center border border-neutral-200 divide-x rtl:divide-x-reverse divide-neutral-200">
                  <button
                    type="button"
                    onClick={() => adjustZoom(0.35)}
                    aria-label={isAr ? 'تكبير' : 'Zoom in'}
                    className="w-10 h-10 text-neutral-600 hover:text-[#111111] hover:bg-neutral-50 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" strokeWidth={1.5} />
                  </button>

                  <span className="px-2.5 text-[11px] font-mono tabular-nums text-[#111111] font-medium select-none">
                    {Math.round(view.scale * 100)}%
                  </span>

                  <button
                    type="button"
                    onClick={() => adjustZoom(-0.35)}
                    aria-label={isAr ? 'تصغير' : 'Zoom out'}
                    className="w-10 h-10 text-neutral-600 hover:text-[#111111] hover:bg-neutral-50 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" strokeWidth={1.5} />
                  </button>

                  <button
                    type="button"
                    onClick={() => applyPreset(MODAL_PRESETS[0])}
                    aria-label={isAr ? 'إعادة الضبط' : 'Reset view'}
                    className="w-10 h-10 text-neutral-600 hover:text-[#111111] hover:bg-neutral-50 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                </div>

                {onActivate && (
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onActivate();
                    }}
                    className="sm:hidden inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-none bg-[#111111] hover:bg-[#EC4858] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{isAr ? 'عرض القطعة' : 'View Piece'}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
