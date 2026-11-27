"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";

const LaserFlow = dynamic(() => import("./react-bits/LaserFlow"), { ssr: false });

export function MarketingDemoStage({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) {
      return;
    }

    const motion = window.matchMedia("(min-width: 700px) and (prefers-reduced-motion: no-preference)");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setAnimate(true);
        observer.unobserve(element);
      },
      { rootMargin: "150px" },
    );

    const observe = () => {
      if (motion.matches) observer.observe(element);
      else {
        observer.disconnect();
        setAnimate(false);
      }
    };

    observe();
    motion.addEventListener("change", observe);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", observe);
    };
  }, []);

  return (
    <div ref={stage} className="market-laser-stage">
      <div className="market-laser-light" aria-hidden="true">
        {animate && (
          <LaserFlow
            surfaceRef={surface}
            beamPosition={0.75}
            color="#62dcc3"
            intensity={1.1}
            beamWidth={0.82}
            flare={1.05}
            spread={1.45}
            spill={0.7}
            fog={0.38}
            dust={0.6}
            streaks={0.7}
            dots={0.6}
            pulse={0.45}
            speed={0.58}
            dpr={0.8}
            intro={false}
            mouseInteraction={false}
          />
        )}
        <span className="market-laser-fallback" />
      </div>
      <div className="market-laser-surface" ref={surface}>
        {children}
      </div>
    </div>
  );
}
