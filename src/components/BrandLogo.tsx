type BrandLogoProps = {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
};

/** Official CheckIn mark from the X banner brand kit: a red ring broken open at the top right, with a white check. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className={className} aria-hidden="true">
      <circle cx="256" cy="256" r="256" fill="#09090D" />
      <path d="M363.2 166 A140 140 0 1 0 363.2 346" fill="none" stroke="#E84142" strokeWidth={64} />
      <polyline
        points="190,262 246,322 398,166"
        fill="none"
        stroke="#09090D"
        strokeWidth={76}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="190,262 246,322 398,166"
        fill="none"
        stroke="#F7F5F8"
        strokeWidth={44}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({ className, markClassName, wordmarkClassName }: BrandLogoProps) {
  return (
    <span className={["inline-flex items-center", className].filter(Boolean).join(" ")}>
      <LogoMark className={markClassName} />
      <span className={wordmarkClassName}>CheckIn</span>
    </span>
  );
}
