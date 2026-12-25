export const SCROLL_CONTAINER_ID = 'kk-main-scroll';

let scrollContainerEl: HTMLElement | null = null;

/**
 * Shared ref-like object compatible with motion/react useScroll({ container }).
 */
export const scrollContainerRef: { current: HTMLElement | null } = {
  current: null,
};

export function registerScrollContainer(el: HTMLElement | null) {
  scrollContainerEl = el;
  scrollContainerRef.current = el;
}

export function getScrollContainer(): HTMLElement | null {
  if (scrollContainerEl && scrollContainerEl.isConnected) {
    return scrollContainerEl;
  }
  if (typeof document !== 'undefined') {
    const found = document.getElementById(SCROLL_CONTAINER_ID);
    if (found) {
      scrollContainerEl = found;
      scrollContainerRef.current = found;
      return found;
    }
  }
  return null;
}

export function getScrollTop(): number {
  const el = getScrollContainer();
  if (el) return el.scrollTop;
  return typeof window !== 'undefined' ? window.scrollY : 0;
}

export function getScrollMetrics(): {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
} {
  const el = getScrollContainer();
  if (el) {
    return {
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    };
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    return {
      scrollTop: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: window.innerHeight,
    };
  }
  return { scrollTop: 0, scrollHeight: 0, clientHeight: 0 };
}

export function setScrollTop(y: number, behavior: ScrollBehavior = 'instant' as ScrollBehavior) {
  const el = getScrollContainer();
  if (el) {
    if (behavior === 'instant' || behavior === 'auto') {
      el.scrollTop = y;
    } else {
      el.scrollTo({ top: y, behavior });
    }
    return;
  }
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: y, behavior });
  }
}
