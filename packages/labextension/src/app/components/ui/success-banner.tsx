import React from 'react';
import { CircleCheck } from 'lucide-react';

interface ISuccessBannerProps {
  message: string;
}

export const SuccessBanner = (props: ISuccessBannerProps) => {
  return (
    <div
      className="bg-[#E9F5D2] dark:bg-[#30420F] flex flex-row w-full border rounded-xs border-[#6A9816] dark:border-[#7AAE19] p-4 gap-2"
      role="alert"
    >
      <CircleCheck className={'fill-[#6A9816] dark:fill-[#7AAE19] dark:[&>circle]:stroke-transparent dark:[&>path]:stroke-[#30420F] size-6'} />
      <div>
        <p className="font-medium">Success</p>
        <p className={'text-secondary-background'}>{props.message}</p>
      </div>
    </div>
  );
};
