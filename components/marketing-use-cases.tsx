"use client";

import { useEffect, useRef, useState } from "react";
import { useLenis } from "lenis/react";
import {
  ArrowUpRight,
  BookOpenText,
  FileText,
  Headphones,
  Monitor,
  ShoppingBag,
} from "lucide-react";
import { BrandMark } from "./brand";

const examples = [
  {
    label: "Retail and ecommerce",
    icon: ShoppingBag,
    title: "Help shoppers after checkout.",
    description: "Give customers a place to ask about returns, shipping, and warranty coverage using the policies your team already publishes.",
    sources: ["Returns policy", "Shipping guide", "Warranty terms"],
    question: "Can I return an item I bought online?",
    answer: "Unused items can be returned within 30 days of delivery. Contact support with your order number to start a return.",
    citation: "Returns policy",
  },
  {
    label: "Software and SaaS",
    icon: Monitor,
    title: "Answer product setup questions.",
    description: "Help customers find the right step in your setup guides, account instructions, or documentation without leaving the product.",
    sources: ["Getting started guide", "Workspace setup", "Account FAQ"],
    question: "How do I invite someone to my workspace?",
    answer: "Open Settings, choose Team members, then create an invitation with their work email and role.",
    citation: "Workspace setup",
  },
  {
    label: "Service businesses",
    icon: Headphones,
    title: "Set expectations before a visit.",
    description: "Answer common questions about appointments, preparation, and service policies using the information your team gives clients.",
    sources: ["Appointment FAQ", "Preparation guide", "Service policies"],
    question: "What should I bring to my first appointment?",
    answer: "Bring your booking confirmation and any documents listed in your confirmation email.",
    citation: "Preparation guide",
  },
];

export function MarketingUseCases() {
  const [selected, setSelected] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const active = useRef(0);
  const layout = useRef<{ top: number; interval: number; length: number } | null>(null);
  const lenis = useLenis();
  const example = examples[selected];

  useEffect(() => {
    const runway = track.current;
    const scene = panel.current;
    if (!runway || !scene || !("ResizeObserver" in window)) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const header = document.querySelector(".public-header");
    let frame = 0;

    function update() {
      frame = 0;
      const geometry = layout.current;
      if (!geometry || !runway) return;

      const position = Math.max(0, geometry.top - runway.getBoundingClientRect().top);
      const index = Math.min(examples.length - 1, Math.floor(position / geometry.interval));
      const stepStart = index * geometry.interval;
      const stepLength = Math.min(geometry.interval, geometry.length - stepStart);
      const progress = Math.min(1, (position - stepStart) / stepLength);
      runway.style.setProperty("--case-progress", String(progress));

      if (active.current !== index) {
        active.current = index;
        setSelected(index);
      }
    }

    function onScroll() {
      if (layout.current && !frame) frame = requestAnimationFrame(update);
    }

    const measure = () => {
      const top = (header?.getBoundingClientRect().height ?? 65) + 14;
      const available = window.innerHeight - top - 15;
      if (motion.matches || scene.offsetHeight > available) {
        layout.current = null;
        runway.removeAttribute("data-pinned");
        return;
      }

      const interval = Math.max(235, Math.min(410, Math.round(window.innerHeight * 0.44)));
      const length = interval * examples.length;
      layout.current = { top, interval, length };
      runway.style.setProperty("--case-pin-top", `${top}px`);
      runway.style.setProperty("--case-scroll-distance", `${length}px`);
      runway.setAttribute("data-pinned", "");
      onScroll();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(scene);
    if (header) observer.observe(header);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    motion.addEventListener("change", measure);
    measure();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      motion.removeEventListener("change", measure);
      cancelAnimationFrame(frame);
      layout.current = null;
      runway.removeAttribute("data-pinned");
    };
  }, []);

  function selectExample(index: number) {
    if (active.current === index) return;
    active.current = index;
    setSelected(index);

    const geometry = layout.current;
    if (track.current && geometry) {
      const start = track.current.getBoundingClientRect().top + window.scrollY - geometry.top;
      const target = start + (index + 0.12) * geometry.interval;
      if (lenis) lenis.scrollTo(target, { immediate: true });
      else window.scrollTo({ top: target, behavior: "instant" });
    }
  }

  return (
    <section className="market-section market-use-cases" id="use-cases">
      <div className="market-case-track" ref={track}>
        <div className="public-inner wrap market-case-hold" ref={panel}>
          <div className="market-section-head" data-cascade>
            <div><h2>What your team can build.</h2></div>
            <p>Start with the questions people already ask your business.</p>
          </div>
          <div className="market-case-panel">
            <div className="market-case-sidebar">
              <div className="market-case-tabs" role="group" aria-label="Business use cases">
                {examples.map(({ label, icon: Icon }, index) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={selected === index}
                    aria-controls="market-case-story market-case-example"
                    onClick={() => selectExample(index)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div className="market-case-story" id="market-case-story">
                <div className="market-case-copy" key={example.title}>
                  <h3>{example.title}</h3>
                  <p>{example.description}</p>
                </div>
              </div>
              <a href="#demo" className="inline-link">Try the citation demo <ArrowUpRight size={16} /></a>
            </div>
            <div className="market-case-stage">
              <div className="market-case-backdrop" aria-hidden="true" />
              <div className="market-case-sample" id="market-case-example">
                <header>
                  <BrandMark />
                  <div><strong>Support assistant</strong><small>Example interaction</small></div>
                </header>
                <div className="market-case-thread" aria-live="polite" aria-atomic="true">
                  <div className="market-case-exchange" key={example.question}>
                    <p className="case-question">{example.question}</p>
                    <div className="case-answer">
                      <p>{example.answer}</p>
                      <span><BookOpenText size={14} aria-hidden="true" />{example.citation}</span>
                    </div>
                  </div>
                </div>
                <div className="market-case-sources" key={example.citation}>
                  <p>Example sources</p>
                  <ul aria-label="Sources for this example">
                    {example.sources.map((source) => (
                      <li key={source}><FileText size={14} aria-hidden="true" />{source}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
