"use client";

import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpenText,
  Bot,
  Check,
  FileText,
  PanelTop,
  Sparkles,
} from "lucide-react";
import { BrandMark } from "./brand";

const cases = [
  {
    label: "Returns",
    title: "Returns policy",
    section: "Returns & refunds",
    type: "Policy document",
    question: "How long do I have to return an order?",
    answer:
      "You can return unused items within 30 days of delivery. Contact support with your order number to start the return.",
    excerpt:
      "Unused items may be returned within 30 days of delivery. Contact support with your order number and the item you want to return.",
  },
  {
    label: "Order tracking",
    title: "Shipping guide",
    section: "Order tracking",
    type: "Help center article",
    question: "Where can I find my tracking link?",
    answer:
      "The shipping confirmation email includes your tracking link. Tracking can take one business day to update after shipment.",
    excerpt:
      "The shipping confirmation email includes a tracking link. Tracking can take up to one business day to update after shipment.",
  },
  {
    label: "Warranty",
    title: "Warranty terms",
    section: "Coverage",
    type: "Policy document",
    question: "How long does the warranty last?",
    answer:
      "The warranty lasts one year from purchase and covers manufacturing defects. Contact support with your proof of purchase.",
    excerpt:
      "The product warranty lasts one year from purchase and covers manufacturing defects. Contact support with your proof of purchase and a description of the defect.",
  },
];

export function MarketingDemo() {
  const [selected, setSelected] = useState(0);
  const [showSource, setShowSource] = useState(false);
  const item = cases[selected];

  return (
    <div className="demo-frame app-frame" data-visual data-ui>
      <div className="demo-toolbar">
        <span>
          <PanelTop size={17} /> Playground
        </span>
        <span className="demo-status">
          <i /> Interactive demo
        </span>
      </div>
      <div className="demo-body">
        <div className="demo-menu">
          <span className="demo-menu-label">
            <BookOpenText size={16} /> Try a question
          </span>
          {cases.map((item, index) => (
            <button
              type="button"
              key={item.label}
              aria-pressed={index === selected}
              onClick={() => {
                setSelected(index);
                setShowSource(false);
              }}
            >
              <span>{item.label}</span>
              <ArrowDownRight size={15} />
            </button>
          ))}
        </div>
        <div className="demo-chat">
          <div className="demo-chat-head">
            <BrandMark />
            <div>
              <strong>Store support</strong>
              <small>Customer view</small>
            </div>
            <Bot size={19} />
          </div>
          <div
            className="demo-exchange"
            aria-live="polite"
            aria-atomic="true"
            key={item.label}
          >
            <p className="demo-question">{item.question}</p>
            <div className="demo-reply">
              <Sparkles size={17} />
              <div>
                <p>{item.answer}</p>
                <button
                  className="demo-cite"
                  type="button"
                  aria-controls="demo-source"
                  aria-expanded={showSource}
                  onClick={() => setShowSource((visible) => !visible)}
                >
                  <FileText size={14} />
                  {item.title}
                  <ArrowUpRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
        <aside
          className="demo-evidence"
          id="demo-source"
          aria-label="Retrieved source"
        >
          <div className="demo-evidence-icon">
            <FileText size={20} />
          </div>
          <span className="demo-evidence-type">{item.type}</span>
          <strong>{item.title}</strong>
          <span>{item.section}</span>
          {showSource && <blockquote>{item.excerpt}</blockquote>}
          <span className="evidence-cited">
            <Check size={14} /> Cited in answer
          </span>
        </aside>
      </div>
    </div>
  );
}
