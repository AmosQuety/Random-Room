import type { GlyphProps } from "../types";

export function SecretSantaGlyph({ className = "size-10" }: GlyphProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect x="7" y="20" width="34" height="22" rx="3" className="fill-accent stroke-ink" strokeWidth="3" />
      <rect x="4" y="13" width="40" height="9" rx="2" className="fill-card stroke-ink" strokeWidth="3" />
      <path d="M24 13v29" className="stroke-ink" strokeWidth="5" />
      <path d="M24 13v29" className="stroke-tomato" strokeWidth="2.5" />
      <path d="M24 13c-3-6-11-7-11-2s8 2 11 2c3 0 11 3 11-2s-8-4-11 2z" className="fill-tomato stroke-ink" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
