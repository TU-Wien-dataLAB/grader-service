import React from 'react';
import { cn } from '../app/lib/utils';

export function TrashIcon({ className }: { className?: string }) {
  return(
  <svg
    width={16}
    height={16}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={cn('text-[#006699]', className)}
  >
    <path
      d="M10.0013 2.66667H13.3346V4H12.668V12.6667C12.668 13.0333 12.5372 13.347 12.276 13.6081C12.0149 13.8692 11.7013 14 11.3346 14H4.66797C4.3013 14 3.98767 13.8692 3.72656 13.6081C3.46545 13.347 3.33464 13.0333 3.33464 12.6667V4H2.66797V2.66667H6.0013V2H10.0013V2.66667ZM6.0013 11.3333H7.33464V5.33333H6.0013V11.3333ZM8.66797 11.3333H10.0013V5.33333H8.66797V11.3333Z"
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
    />
  </svg>
  );
};