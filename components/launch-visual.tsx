import Image from "next/image";
import { ArrowUpRight, FileText } from "lucide-react";
import { BrandMark } from "./brand";

export function LaunchVisual() {
  return (
    <div className="launch-visual" data-visual>
      <div className="launch-stage">
        <div className="launch-art">
          <Image
            src="/knowledge-stack.webp"
            alt=""
            fill
            sizes="(max-width: 780px) 100vw, 640px"
            unoptimized
            preload
          />
          <span className="launch-beam" aria-hidden="true" />
        </div>
        <div className="visual-input visual-glass">
          <span className="visual-input-icon">
            <FileText size={17} />
          </span>
          <span>
            <strong>Returns policy</strong>
            <small>Knowledge source</small>
          </span>
        </div>
        <a
          href="#demo"
          className="visual-answer visual-glass"
          aria-label="Try the sample support assistant"
        >
          <span className="visual-answer-head">
            <BrandMark />
            <span>
              <strong>Support assistant</strong>
              <small>Product demo</small>
            </span>
            <ArrowUpRight size={16} />
          </span>
          <span className="visual-answer-text">
            You can return unused items within 30 days of delivery.
          </span>
          <span className="visual-citation">
            <FileText size={12} /> Returns policy
          </span>
        </a>
      </div>
    </div>
  );
}
