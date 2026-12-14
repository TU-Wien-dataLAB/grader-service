import React, { ReactNode } from 'react';
import { Info } from 'lucide-react';

interface IInformationBannerProps {
    title: string;
    message: ReactNode;
}

export const InformationBanner = (props: IInformationBannerProps) => {
  return (
    <div
      className="bg-[#E0F5FF] dark:bg-[#002738] flex flex-row w-full border rounded-xs border-[#0088CC] dark:border-[#0099E6] p-4 gap-2"
      role="alert"
    >
      <Info className={'fill-[#0088CC] dark:fill-[#0099E6] text-[#E0F5FF] dark:text-[#002738] size-6'} />
      <div>
        <p className="font-medium">{props.title}</p>
        <div className={'text-secondary-background'}>{props.message}</div>
      </div>
    </div>
  );
};