import type { SVGProps } from 'react';

/**
 * Simple UH-60 Black Hawk outline icon matched to sibling Lucide stroke icons.
 * Uses `currentColor` so it inherits active/inactive theme colors cleanly at any scale.
 */
export function BlackHawkIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-testid="black-hawk-icon"
      className={className}
      {...props}
    >
      {/* Main rotor & mast */}
      <path d="M4.5 5.5h17" />
      <path d="M13 5.5v2.9" />

      {/* Simple UH-60 fuselage, twin-engine deck, tail boom & swept tail fin outline */}
      <path d="M2 7l2.6 4.4 5.2-.6 1.5-2.3h4.1l3.6 3.3 2.8 1.3c.45.2.4.95-.05 1.2l-1.95.8h-9.4l-1.7-1.8-4.5-.3-1.1-.9L2 7Z" />

      {/* Forward main wheel & rear tailwheel */}
      <circle cx="17.4" cy="17.0" r="1.2" />
      <circle cx="4.1" cy="14.95" r="0.85" />
    </svg>
  );
}
