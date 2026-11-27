"use client";

import { useEffect, useRef, type ReactNode } from "react";

const pauseBetweenItems = 360;

function revealOnScroll(root: HTMLElement) {
  const sequences = Array.from(root.querySelectorAll<HTMLElement>("[data-scroll-sequence]"), (group) => {
    group.classList.add("sequence-ready");
    return {
      group,
      section: group.closest("section") ?? group,
      items: Array.from(group.children),
      next: 0,
      nextAt: 0,
    };
  });

  let frame = 0;
  let timer = 0;

  function schedule() {
    if (!frame) frame = requestAnimationFrame(reveal);
  }

  function reveal(now: number) {
    frame = 0;
    window.clearTimeout(timer);
    let wakeIn = Infinity;
    const viewport = window.innerHeight;
    const scrollStep = Math.min(150, Math.max(90, viewport * 0.16));

    for (const sequence of sequences) {
      const { items, next, section } = sequence;
      const item = items[next];
      if (!item || item.getBoundingClientRect().top > viewport * 0.84) continue;

      // On wide screens several items can fit in view at once. Give each one
      // its own scroll threshold, measured from the start of the section.
      if (next > 0 && section.getBoundingClientRect().top > 72 - next * scrollStep) continue;

      if (now >= sequence.nextAt) {
        item.classList.add("has-entered");
        sequence.next++;
        sequence.nextAt = now + pauseBetweenItems;
      }

      if (sequence.next < items.length) wakeIn = Math.min(wakeIn, sequence.nextAt - now);
    }

    if (Number.isFinite(wakeIn)) timer = window.setTimeout(schedule, wakeIn);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  schedule();

  return () => {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    for (const { group } of sequences) group.classList.remove("sequence-ready");
  };
}

export function MarketingMotion({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = frame.current;
    if (!root || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stopSequence = revealOnScroll(root);
    if (!("IntersectionObserver" in window)) return stopSequence;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("has-entered");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.16 },
    );
    root
      .querySelectorAll("[data-cascade], [data-focus-reveal]")
      .forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      stopSequence();
    };
  }, []);
  return (
    <main id="main" className="marketing-main" ref={frame}>
      {children}
    </main>
  );
}
