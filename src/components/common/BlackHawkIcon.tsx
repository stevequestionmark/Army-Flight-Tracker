import type { SVGProps } from 'react';

/**
 * Clean left-facing UH-60 Black Hawk outline icon modeled after UH60 outline.webp.
 * Uses `currentColor` stroke styling matched to sibling Lucide navigation icons.
 */
export function BlackHawkIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-testid="black-hawk-icon"
      className={className}
      {...props}
    >
      {/* Swept main rotor & mast */}
      <path d="M1.2 8.1L8.8 8.3L16.8 6.4" />
      <path d="M8.8 8.3V10.4" />

      {/* Left-facing UH-60 fuselage, arched engine fairing, tail boom & canted tail pylon */}
      <path d="M8.8 10.4C11.4 10.45 12.9 11.2 14.4 12.3L18.4 13.7L20.7 10.1L19.8 14.9L16.9 15.9H5.4C3.3 15.8 2.2 15.15 2.2 14.15C2.2 13.55 2.75 13.45 3.15 13.35L5.5 11.1L8.8 10.4Z" />

      {/* Iconic 4-blade X-shaped tail rotor at the top of the tail pylon */}
      <path d="M19.3 6.9L22.2 12.5" strokeWidth="1.45" />
      <path d="M18.3 11.3L23.0 8.5" strokeWidth="1.45" />

      {/* Forward main wheel & slanted strut */}
      <path d="M6.4 15.9L7.1 16.65" />
      <circle cx="7.45" cy="17.5" r="1.25" />

      {/* Rear tailwheel & slanted strut */}
      <path d="M16.5 15.9L17.65 17.65" />
      <circle cx="18.0" cy="18.35" r="0.85" />
    </svg>
  );
}
