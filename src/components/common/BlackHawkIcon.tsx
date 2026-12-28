import type { SVGProps } from 'react';

/**
 * Elongated left-facing UH-60 Black Hawk outline icon modeled after UH60 outline.webp.
 * Uses a wide 38×20 viewBox and `currentColor` stroke styling matched to sibling Lucide icons.
 */
export function BlackHawkIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 38 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-testid="black-hawk-icon"
      className={className}
      {...props}
    >
      {/* Long swept main rotor & mast */}
      <path d="M1.2 6.8L13.8 7.3L26.2 5.4" />
      <path d="M13.8 7.3V9.3" />

      {/* Elongated left-facing UH-60 fuselage, arched engine fairing, long tail boom & canted tail pylon */}
      <path d="M13.8 9.3C17.2 9.4 19.6 10.1 21.8 11.2L29.6 12.2L33.4 8.2L32.3 12.8L32.8 13.8L31.6 13.5L27.5 14.3H6.8C4.6 14.2 3.5 13.6 3.5 12.7C3.5 12.1 4.0 12.0 4.5 11.9L7.6 9.9L13.8 9.3Z" />

      {/* Iconic 4-blade X-shaped tail rotor */}
      <path d="M31.9 5.0L35.3 11.0" strokeWidth="1.35" />
      <path d="M30.8 9.5L36.8 6.4" strokeWidth="1.35" />

      {/* Forward main wheel & slanted strut */}
      <path d="M9.6 14.3L10.5 15.1" />
      <circle cx="11.0" cy="16.0" r="1.45" />

      {/* Smaller rear tailwheel & longer slanted strut */}
      <path d="M27.1 14.3L28.6 16.2" strokeWidth="1.35" />
      <circle cx="29.0" cy="16.75" r="0.65" strokeWidth="1.2" />
    </svg>
  );
}
