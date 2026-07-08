import { ImageResponse } from "next/og"

export const size = { width: 180, height: 180 }
export const contentType = "image/png"

// iOS applies its own rounded-corner mask, so this renders full-bleed (no radius).
export default function AppleIcon() {
  return new ImageResponse(
    (
      <svg width="180" height="180" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
        <rect width="32" height="32" fill="#F97316" />
        <circle cx="16" cy="17" r="8.5" fill="none" stroke="white" strokeWidth="1.5" />
        <circle cx="16" cy="17" r="5.5" fill="white" opacity="0.2" />
        <line x1="11.5" y1="9" x2="11.5" y2="13" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="13" y1="9" x2="13" y2="13" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="14.5" y1="9" x2="14.5" y2="13" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M11.5 13 Q13 14.5 13 15.5 L13 23" stroke="white" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        <path d="M19.5 9 C19.5 9 21.5 10 21.5 13 L19.5 13 Z" fill="white" />
        <line x1="19.5" y1="13" x2="19.5" y2="23" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    ),
    { ...size },
  )
}
