import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCurrentUserQuery } from '../../../services/queries/users.queries';
import { HeaderIcons } from '../../../assets/header-icons';
import { useTranslation } from 'react-i18next';

export const Header = () => {
  const { data: user } = useQuery(getCurrentUserQuery());
  const { t } = useTranslation();

  return (
    <div className={'flex self-stretch sticky bg-[#FAE2D5] h-29 p-6 items-end'}>
      <h1 className={'flex text-2xl font-bold'}>
        {t('course.hello', { name: user })}
      </h1>
      <div className={'flex pr-15 items-start ml-auto'}>
        <HeaderIcons />
      </div>
    </div>
  );
};
