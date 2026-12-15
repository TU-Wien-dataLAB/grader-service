import React from 'react';
import { useId } from 'react';
import { cn } from '../app/lib/utils';


type IconProps = { className?: string };

type MaskedIconProps = IconProps & {
  /** the filled shape */
  d: string;
  /** what gets punched out of the shape */
  cutout: React.ReactNode;
};

function MaskedIcon({ className, d, cutout }: MaskedIconProps) {
  const id = useId().replace(/:/g, '');

  return (
    <svg
      viewBox="0 0 24 24"
      className={cn('size-5 fill-primary', className)}
      aria-hidden="true"
    >
      <defs>
        <mask
          id={id}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="24"
          height="24"
        >
          <rect width="24" height="24" fill="white" />
          {cutout}
        </mask>
      </defs>
      <path d={d} mask={`url(#${id})`} />
    </svg>
  );
}

export function PencilFilled({ className }: IconProps) {
  return (
    <MaskedIcon
      className={className}
      d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
      cutout={
        <path
          d="m15 5 4 4"
          stroke="black"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />
      }
    />
  );
}

export function EyeFilled({ className }: IconProps) {
  return (
    <MaskedIcon
      className={className}
      d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
      cutout={
        <>
          {/* iris: punched out */}
          <circle cx="12" cy="12" r="3.5" fill="black" />
          {/* pupil: filled back in */}
          <circle cx="12" cy="12" r="1.5" fill="white" />
        </>
      }
    />
  );
}