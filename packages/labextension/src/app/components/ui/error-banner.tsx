import React from 'react';
import { OctagonAlert } from 'lucide-react';

interface IErrorBannerProps {
  title?: string | "Error";
  message: string;
}

export const ErrorBanner = (props: IErrorBannerProps) => {
  return (
    <div
      className="bg-[#FCE8EA] dark:bg-[#340000] w-full flex flex-row border rounded-xs border-[#DC182C] dark:border-[#E72639] p-4 gap-2"
      role="alert"
    >
      <OctagonAlert className={'text-[#DC182C] dark:text-[#E72639] size-6'} />
      <div>
        <p className="font-medium">{props.title}</p>
        <p className={'text-secondary-background'}>
          {props.message || 'Something went wrong. Please tyr again.'}
        </p>
      </div>
    </div>
  );
};
