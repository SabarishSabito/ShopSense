import { useEffect, useRef, type ReactNode } from 'react';

interface CarouselSlide {
  id: string;
  label: string;
  content: ReactNode;
}

interface InfiniteCardCarouselProps {
  slides: CarouselSlide[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  reducedMotion: boolean;
}

/** Normalize any number into [0, n) */
function wrapMod(value: number, n: number): number {
  return ((value % n) + n) % n;
}

/** Shortest signed cyclic distance from currentPos to slideIndex in (-n/2, n/2] */
function cyclicDelta(slideIndex: number, currentPos: number, n: number): number {
  let d = slideIndex - currentPos;
  while (d > n / 2) d -= n;
  while (d <= -n / 2) d += n;
  return d;
}

/**
 * GPU-accelerated infinite vertical card loop driven by wheel, touch, keyboard, and nav clicks.
 * Uses frame-rate-independent exponential damping in requestAnimationFrame so it runs smoothly
 * at 90Hz/120Hz+ with zero scroll-jump when wrapping past the last card back to the first.
 */
export default function InfiniteCardCarousel({
  slides,
  activeIndex,
  onActiveIndexChange,
  reducedMotion,
}: InfiniteCardCarouselProps) {
  const n = slides.length;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Continuous virtual position (unbounded float) and target position
  const posRef = useRef(activeIndex);
  const targetRef = useRef(activeIndex);
  const reportedIdxRef = useRef(activeIndex);
  const snapTimerRef = useRef<number | null>(null);
  const touchYRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  // Sync external activeIndex changes (e.g. clicking top nav tab) via shortest cyclic path
  useEffect(() => {
    const currentWrapped = wrapMod(targetRef.current, n);
    let delta = activeIndex - currentWrapped;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    if (Math.abs(delta) > 0.001) {
      targetRef.current += delta;
      reportedIdxRef.current = activeIndex;
    }
  }, [activeIndex, n]);

  // Helper to apply GPU-only transforms directly to slide DOM nodes (zero React re-renders per frame)
  const applyTransforms = (pos: number) => {
    const wrappedPos = wrapMod(pos, n);
    for (let i = 0; i < n; i++) {
      const el = slideRefs.current[i];
      if (!el) continue;
      const d = cyclicDelta(i, wrappedPos, n);
      const absD = Math.abs(d);

      if (absD > 1.35) {
        el.style.visibility = 'hidden';
        el.style.pointerEvents = 'none';
        continue;
      }

      const translateY = d * 102; // % of viewport slot height
      const scale = Math.max(0.92, 1 - absD * 0.06);
      const opacity = Math.max(0, Math.min(1, 1 - absD * 0.85));

      el.style.visibility = 'visible';
      el.style.opacity = opacity.toFixed(4);
      el.style.transform = `translate3d(0, ${translateY.toFixed(3)}%, 0) scale(${scale.toFixed(4)})`;
      el.style.pointerEvents = absD < 0.32 ? 'auto' : 'none';
      el.style.zIndex = absD < 0.5 ? '20' : '10';
    }
  };

  useEffect(() => {
    const scheduleSnap = () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
      snapTimerRef.current = window.setTimeout(() => {
        targetRef.current = Math.round(targetRef.current);
      }, 130);
    };

    const onWheel = (e: WheelEvent) => {
      // Allow horizontal scrolling inside nav/tables if user scrolls horizontally
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const norm = Math.max(-180, Math.min(180, e.deltaY));
      targetRef.current += norm / 420;
      scheduleSnap();
    };

    const onTouchStart = (e: TouchEvent) => {
      touchYRef.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchYRef.current === null) return;
      const curY = e.touches[0]?.clientY ?? touchYRef.current;
      const diff = touchYRef.current - curY;
      touchYRef.current = curY;
      targetRef.current += diff / 280;
      scheduleSnap();
    };

    const onTouchEnd = () => {
      touchYRef.current = null;
      scheduleSnap();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        targetRef.current = Math.round(targetRef.current) + 1;
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        targetRef.current = Math.round(targetRef.current) - 1;
      }
    };

    const stage = stageRef.current;
    stage?.addEventListener('wheel', onWheel, { passive: false });
    stage?.addEventListener('touchstart', onTouchStart, { passive: true });
    stage?.addEventListener('touchmove', onTouchMove, { passive: true });
    stage?.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    // 90Hz/120Hz+ frame-rate independent animation loop
    const tick = (now: number) => {
      if (lastTimeRef.current === 0) lastTimeRef.current = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      if (reducedMotion) {
        posRef.current = Math.round(targetRef.current);
      } else {
        // Exponential smoothing calibrated for crisp 90Hz+ response without overshoot
        const factor = 1 - Math.exp(-10.5 * dt);
        const diff = targetRef.current - posRef.current;
        if (Math.abs(diff) < 0.0005) {
          posRef.current = targetRef.current;
        } else {
          posRef.current += diff * factor;
        }
      }

      applyTransforms(posRef.current);

      const nearest = wrapMod(Math.round(posRef.current), n);
      if (nearest !== reportedIdxRef.current) {
        reportedIdxRef.current = nearest;
        onActiveIndexChange(nearest);
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    applyTransforms(posRef.current);
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      stage?.removeEventListener('wheel', onWheel);
      stage?.removeEventListener('touchstart', onTouchStart);
      stage?.removeEventListener('touchmove', onTouchMove);
      stage?.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
      if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, reducedMotion]);

  return (
    <div
      ref={stageRef}
      className="relative w-full flex-1 overflow-hidden select-none"
      style={{ minHeight: 'calc(100vh - 150px)' }}
    >
      {slides.map((slide, idx) => (
        <div
          key={slide.id}
          ref={(el) => {
            slideRefs.current[idx] = el;
          }}
          className="absolute inset-0 flex items-center justify-center px-4 py-2 sm:px-6"
          style={{
            willChange: 'transform, opacity',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          <div className="w-full max-w-6xl">{slide.content}</div>
        </div>
      ))}

      {/* Vertical loop position dots (right edge) */}
      <div
        className="hidden md:flex flex-col items-center gap-2.5 fixed right-5 top-1/2 -translate-y-1/2 z-30"
        aria-label="Carousel sections"
      >
        {slides.map((slide, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => onActiveIndexChange(idx)}
              title={slide.label}
              aria-label={`Jump to ${slide.label}`}
              className={`rounded-full transition-all duration-200 ${
                active
                  ? 'h-6 w-2 bg-teal-300 shadow-[0_0_10px_rgba(45,212,191,0.7)]'
                  : 'h-2 w-2 bg-white/30 hover:bg-white/65'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
