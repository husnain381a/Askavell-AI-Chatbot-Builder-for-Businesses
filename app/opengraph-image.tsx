import { ImageResponse } from "next/og";
import { brand } from "@/lib/config";

export const alt = "Askavell, AI chatbots for your business";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function SocialImage() {
  return new ImageResponse(
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      width: "100%", height: "100%", padding: "76px", color: "#f0fbf8",
      background: "radial-gradient(circle at 79% 46%, #164745, #101e22 37%, #0b1418 72%)",
      border: "2px solid #284440",
    }}>
      <div style={{ display: "flex", flexDirection: "column", width: 690 }}>
        <div style={{ color: "#a4ebda", fontSize: 42, fontWeight: 700, marginBottom: 35 }}>{brand.name}</div>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.07, letterSpacing: -3 }}>AI chatbots for your business</div>
        <div style={{ fontSize: 28, color: "#b5cec9", marginTop: 30 }}>Answers from your documents, with sources.</div>
      </div>
      <svg width="290" height="290" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="1" y="1" width="62" height="62" rx="15" fill="#113c39" stroke="#4ea591" strokeWidth=".45" />
        <path d="M32 10 53 21.5 32 33 11 21.5 32 10Z" fill="#b5ffec" />
        <path d="m11 29 21 11.5L53 29v8L32 48.5 11 37v-8Z" fill="#75e6cf" />
        <path d="m32 54 8-4.4v5L32 59l-8-4.4v-5L32 54Z" fill="#54ae9e" />
        <path d="m32 17 8 4.5-8 4.5-8-4.5L32 17Z" fill="#113c39" />
      </svg>
    </div>,
    size,
  );
}
