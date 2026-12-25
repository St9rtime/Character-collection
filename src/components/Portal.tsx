import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getScrollContainer } from '../lib/scrollContainer';

interface PortalProps {
  children: React.ReactNode;
}

/**
 * Renders overlays, sheets, and modals directly into document.body so parent
 * transforms, filters, backdrop-filters, or z-index stacking contexts never
 * hijack position: fixed positioning.
 */
export const Portal: React.FC<PortalProps> = ({ children }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};

let lockCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';
let savedMainOverflowY = '';
let savedOverscroll = '';

/**
 * Reference-counted background scroll lock that keeps the main container scrollTop intact
 * while preventing background page scrolling behind full-screen overlays/modals.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    if (lockCount === 0) {
      savedHtmlOverflow = document.documentElement.style.overflow;
      savedBodyOverflow = document.body.style.overflow;
      savedOverscroll = document.documentElement.style.overscrollBehavior;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overscrollBehavior = 'none';
      const mainEl = getScrollContainer();
      if (mainEl) {
        savedMainOverflowY = mainEl.style.overflowY;
        mainEl.style.overflowY = 'hidden';
      }
    }
    lockCount += 1;
    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.documentElement.style.overflow = savedHtmlOverflow;
        document.body.style.overflow = savedBodyOverflow;
        document.documentElement.style.overscrollBehavior = savedOverscroll;
        const mainEl = getScrollContainer();
        if (mainEl) {
          mainEl.style.overflowY = savedMainOverflowY;
        }
      }
    };
  }, [locked]);
}
