"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Brand } from "./brand";

const sections = [
  { id: "demo", label: "Demo" },
  { id: "use-cases", label: "Use cases" },
  { id: "workflow", label: "Workflow" },
  { id: "integrations", label: "Integrations" },
] as const;

type Section = (typeof sections)[number]["id"];

export function PublicNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<Section | null>(null);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const nav = header.current;
    if (pathname !== "/" || !nav) return;

    const targets = sections.map(({ id }) => ({ id, element: document.getElementById(id) }));
    let frame = 0;

    function update() {
      frame = 0;
      if (!nav) return;
      const height = window.innerHeight;
      const readingLine = Math.min(height - 1, nav.getBoundingClientRect().bottom + Math.min(120, height * 0.14));
      const current = targets.find(({ element }) => {
        const bounds = element?.getBoundingClientRect();
        return bounds && bounds.top <= readingLine && bounds.bottom > readingLine;
      });
      setActiveSection(current?.id ?? null);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    const main = document.querySelector(".marketing-main");
    const resize = "ResizeObserver" in window ? new ResizeObserver(schedule) : null;
    resize?.observe(nav);
    if (main) resize?.observe(main);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    schedule();

    return () => {
      resize?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      cancelAnimationFrame(frame);
    };
  }, [pathname]);

  return (
    <header
      ref={header}
      className="public-header nav"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <div className="public-inner wrap nav-row">
        <Brand inverse />
        <nav
          aria-label="Main"
          className={open ? "public-nav is-open" : "public-nav"}
          id="public-menu"
        >
          {sections.map(({ id, label }) => (
            <Link
              key={id}
              href={`/#${id}`}
              aria-current={pathname === "/" && activeSection === id ? "location" : undefined}
              onClick={() => setOpen(false)}
            >
              {label}
            </Link>
          ))}
          <Link href="/docs" aria-current={pathname === "/docs" ? "page" : undefined} onClick={() => setOpen(false)}>
            Docs
          </Link>
          <Link
            href="/sign-in"
            className="nav-mobile-sign"
            onClick={() => setOpen(false)}
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="nav-compact-apply"
            onClick={() => setOpen(false)}
          >
            Apply for access
          </Link>
        </nav>
        <div className="nav-actions">
          <Link className="nav-sign" href="/sign-in">
            Sign in
          </Link>
          <Link className="button accent nav-cta" href="/register">
            Apply for access <ArrowUpRight size={15} />
          </Link>
          <button
            ref={trigger}
            className="icon-button nav-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="public-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
    </header>
  );
}
