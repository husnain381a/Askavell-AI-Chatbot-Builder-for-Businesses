import Link from "next/link";
import { brand } from "@/lib/config";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={className ?? "brand-icon"} aria-hidden="true">
      <svg viewBox="0 0 32 32" width="24" height="24" fill="none">
        <path d="M16 3 28 9.5 16 16 4 9.5 16 3Z" fill="currentColor" />
        <path
          d="m4 14 12 6.5L28 14v4.5L16 25 4 18.5V14Z"
          fill="currentColor"
          opacity=".76"
        />
        <path
          d="m16 28.5 5-2.7v3.5l-5 2.7-5-2.7v-3.5l5 2.7Z"
          fill="currentColor"
          opacity=".45"
        />
        <path
          d="m16 7.1 4.4 2.4-4.4 2.4-4.4-2.4L16 7.1Z"
          fill="var(--mark-cut,#164d47)"
        />
      </svg>
    </span>
  );
}

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      className={"brand" + (inverse ? " brand-inverse" : "")}
      href="/"
      aria-label={brand.name + " home"}
    >
      <BrandMark />
      <span>{brand.name}</span>
    </Link>
  );
}
