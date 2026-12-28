import type { SVGProps } from 'react';

/**
 * Custom UH-60 Black Hawk helicopter silhouette icon.
 * Uses `currentColor` so it inherits active/inactive theme colors cleanly at any scale.
 */
export function BlackHawkIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-testid="black-hawk-icon"
      className={className}
      {...props}
    >
      {/* Main 4-blade rotor disc & rotor mast */}
      <rect x="4" y="5.1" width="18.2" height="1.35" rx="0.675" />
      <rect x="12.45" y="6.3" width="1.5" height="2.4" rx="0.4" />

      {/* Main fuselage, twin-engine fairing, tapered tail boom, swept tail fin, & cockpit/cabin cutouts */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M1.45 6.85 L3.15 6.85 L5.35 11.15 L9.8 10.55 L11.15 8.65 L15.4 8.65 L16.75 9.35 L19.45 12.1 L22.2 13.15 C22.55 13.3 22.6 13.85 22.25 14.15 L20.4 15.05 L10.35 15.05 L8.65 13.35 L4.15 12.95 L3.05 13.25 L2.45 12.55 L3.3 11.45 L1.45 6.85 Z M15.65 9.85 L15.65 12.35 L18.55 12.35 L16.35 10.15 Z M11.75 10.75 L14.55 10.75 L14.55 12.85 L11.75 12.85 Z"
      />

      {/* Tail rotor hub accent */}
      <circle cx="2.3" cy="7.4" r="1.25" />

      {/* Forward main landing gear strut & wheel */}
      <path d="M16.15 14.85 L17.35 14.85 L18.1 16.55 L17.05 16.9 Z" />
      <circle cx="17.8" cy="17.25" r="1.45" />

      {/* Rear tailwheel strut & wheel */}
      <rect x="3.55" y="12.85" width="0.95" height="2.2" rx="0.35" />
      <circle cx="4.0" cy="15.6" r="0.9" />
    </svg>
  );
}
