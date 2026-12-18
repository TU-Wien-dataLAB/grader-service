import React from 'react';
import { cn } from '../app/lib/utils';

export function SubfolderIcon({ className }: { className?: string }) {
    return (
    <svg
        width={16}
        height={16}
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn('text-[#8D8D8D]', className)}
    >
        <path
        d="M12.5339 12H3.86719V4H5.20052L5.22098 10.6667H12.5339V12Z"
        fill="currentColor"
        />
    </svg>
);
}
