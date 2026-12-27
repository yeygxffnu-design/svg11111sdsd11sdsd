import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface HorizontalDragScrollState {
  containerRef: React.RefObject<HTMLDivElement | null>;
  canScrollLeft: boolean;
  canScrollRight: boolean;
  isOverflowing: boolean;
  isDragging: boolean;
  scrollByStep: (direction: 'left' | 'right', customStepPx?: number) => void;
  containerProps: {
    onMouseDown: (e: React.MouseEvent<HTMLElement>) => void;
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => void;
    onDragStart: (e: React.DragEvent<HTMLElement>) => void;
  };
}

export function useHorizontalDragScroll(
  deps: React.DependencyList = []
): HorizontalDragScrollState {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollEdges, setScrollEdges] = useState({
    canScrollLeft: false,
    canScrollRight: false,
    isOverflowing: false,
  });
  const [isDragging, setIsDragging] = useState(false);

  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const updateScrollEdges = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const cs = window.getComputedStyle(el);
    if (cs.overflowX === 'visible' || cs.display === 'none') {
      setScrollEdges((prev) =>
        prev.canScrollLeft || prev.canScrollRight || prev.isOverflowing
          ? { canScrollLeft: false, canScrollRight: false, isOverflowing: false }
          : prev
      );
      return;
    }

    const cRect = el.getBoundingClientRect();
    if (cRect.width <= 0) return;

    let minLeft = Infinity;
    let maxRight = -Infinity;
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i] as HTMLElement;
      if (child.hidden) continue;
      const r = child.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.left < minLeft) minLeft = r.left;
      if (r.right > maxRight) maxRight = r.right;
    }

    const canScrollLeft = minLeft < Infinity && minLeft < cRect.left - 2;
    const canScrollRight = maxRight > -Infinity && maxRight > cRect.right + 2;
    const isOverflowing =
      canScrollLeft || canScrollRight || el.scrollWidth > el.clientWidth + 2;

    setScrollEdges((prev) => {
      if (
        prev.canScrollLeft === canScrollLeft &&
        prev.canScrollRight === canScrollRight &&
        prev.isOverflowing === isOverflowing
      ) {
        return prev;
      }
      return { canScrollLeft, canScrollRight, isOverflowing };
    });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    updateScrollEdges();
    const rafId = window.requestAnimationFrame(updateScrollEdges);

    const onScroll = () => updateScrollEdges();
    const onResize = () => updateScrollEdges();

    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollEdges());
      ro.observe(el);
    }

    let mo: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(() => updateScrollEdges());
      mo.observe(el, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'style', 'class'],
      });
    }

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const cs = window.getComputedStyle(el);
      if (cs.overflowX === 'visible') return;
      if (el.scrollWidth <= el.clientWidth + 2) return;

      let deltaX = e.deltaX;
      let deltaY = e.deltaY;
      if (e.deltaMode === 1) {
        deltaX *= 32;
        deltaY *= 32;
      } else if (e.deltaMode === 2) {
        deltaX *= el.clientWidth;
        deltaY *= el.clientHeight;
      }

      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        if (deltaX !== 0) {
          e.preventDefault();
          el.scrollLeft += deltaX;
        }
      } else if (deltaY !== 0) {
        e.preventDefault();
        const isRtl = cs.direction === 'rtl';
        el.scrollLeft += isRtl ? -deltaY : deltaY;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      el.removeEventListener('wheel', onWheel);
      ro?.disconnect();
      mo?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateScrollEdges, ...deps]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('mt-hdrag-active');
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const scrollByStep = useCallback((direction: 'left' | 'right', customStepPx?: number) => {
    const el = containerRef.current;
    if (!el) return;
    const step = customStepPx ?? Math.max(180, Math.round(el.clientWidth * 0.58));
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  }, []);

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const el = containerRef.current;
    if (!el) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, option, [contenteditable="true"]')) {
      return;
    }

    const cs = window.getComputedStyle(el);
    if (cs.overflowX === 'visible') return;
    if (el.scrollWidth <= el.clientWidth + 2) return;

    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;
    let moved = false;

    const handleMouseMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      if (!moved && Math.abs(dx) >= 5) {
        moved = true;
        setIsDragging(true);
        document.body.classList.add('mt-hdrag-active');
      }
      if (moved) {
        ev.preventDefault();
        el.scrollLeft = startScrollLeft - dx;
      }
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', cleanup);
      window.removeEventListener('blur', cleanup);
      document.body.classList.remove('mt-hdrag-active');
      setIsDragging(false);

      if (moved) {
        suppressClickRef.current = true;
        if (suppressTimerRef.current !== null) {
          window.clearTimeout(suppressTimerRef.current);
        }
        suppressTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressTimerRef.current = null;
        }, 120);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', cleanup);
    window.addEventListener('blur', cleanup);
  }, []);

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    }
  }, []);

  const onDragStart = useCallback((e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
  }, []);

  return {
    containerRef,
    canScrollLeft: scrollEdges.canScrollLeft,
    canScrollRight: scrollEdges.canScrollRight,
    isOverflowing: scrollEdges.isOverflowing,
    isDragging,
    scrollByStep,
    containerProps: {
      onMouseDown,
      onClickCapture,
      onDragStart,
    },
  };
}
