import React, { ReactNode } from 'react';
import { Info } from 'lucide-react';

interface IInformationBannerProps {
    title: string;
    message: ReactNode;
}

export const InformationBanner = (props: IInformationBannerProps) => {
  return (
    <div
      className="bg-[#E0F5FF] flex flex-row w-full border rounded-xs border-[#0088CC] p-4 gap-2"
      role="alert"
    >
      <Info className={'fill-[#0088CC] text-[#E0F5FF] size-6'} />
      <div>
        <p className="font-medium">{props.title}</p>
        <div className={'text-secondary-background'}>{props.message}</div>
      </div>
    </div>
  );
};