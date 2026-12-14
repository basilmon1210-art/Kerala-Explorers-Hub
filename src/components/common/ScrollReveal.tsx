"use client";

import { useEffect, useRef, useState } from "react";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  /** Stagger delay in ms — pass increasing values for a cascade effect. */
  delay?: number;
}

/**
 * Fades + slides a section in once it scrolls into view. Cheap: one
 * IntersectionObserver per instance, disconnects itself after firing,
 * and does nothing at all for users with prefers-reduced-motion (the
 * CSS in globals.css already collapses the transition to ~0 for them,
 * this just avoids the unnecessary observer).
 */
export default function ScrollReveal({ children, className, delay = 0 }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if(!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches){setVisible(true);return;}
    let timer:number|undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          timer=window.setTimeout(() => setVisible(true), delay);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -80px 0px" },
    );

    observer.observe(node);
    return () => {observer.disconnect();window.clearTimeout(timer);};
  }, [delay]);

  return (
    <div ref={ref} data-reveal data-visible={visible} className={className}>
      {children}
    </div>
  );
}
