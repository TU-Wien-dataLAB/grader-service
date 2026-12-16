import React from 'react';

export const SchoolHatIcon = ({ className }: { className?: string }) => {
  return (
  <svg
    width={16}
    height={16}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <path
      d="M12.668 11.4531L8.0013 14L3.33464 11.4531V8.78646L8.0013 11.3333L12.668 8.78646V11.4531Z"
      fill="#1E1E1E"
    />
    <path
      d="M15.3346 6V11.3333H14.0013V6.72656L8.0013 10L0.667969 6L8.0013 2L15.3346 6Z"
      fill="#1E1E1E"
    />
  </svg>
  );
};
