import React, { useState } from 'react';
import { Button } from '../../shadcn-components/ui/button';
import { ArrowUpDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '../../shadcn-components/ui/dropdown-menu';
import { useTranslation } from 'react-i18next';

interface ISortButtonProps {
  className?: string;
  sortBy: { key: string; dir: string };
  setSortBy: React.Dispatch<React.SetStateAction<{ key: string; dir: string }>>;
}

export const SortButton = (props: ISortButtonProps) => {
  const [sortValue, setSortValue] = useState('');
  const { t } = useTranslation();
  const handleSortChange = (value: string) => {
    setSortValue(value);
    switch (value) {
      case 'date-new-to-old':
        props.setSortBy({ key: 'date', dir: 'desc' });
        break;
      case 'date-old-to-new':
        props.setSortBy({ key: 'date', dir: 'asc' });
        break;
      case 'title-a-z':
        props.setSortBy({ key: 'name', dir: 'asc' });
        break;
      case 'title-z-a':
        props.setSortBy({ key: 'name', dir: 'desc' });
        break;
    }
  };
  return (
    <div className={`flex flex-row justify-center`}>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <Button
              data-testid="sort-btn"
              variant={'link'}
              className={'px-2 justify-self-end underline'}
            >
              <ArrowUpDown
                className={'text-primary size-4 justify-self-center'}
              />
              {t('course.actions.sort')}
            </Button>
          }
        />
        <DropdownMenuContent>
          <DropdownMenuRadioGroup
            value={sortValue}
            onValueChange={handleSortChange}
          >
            <DropdownMenuRadioItem value={'date-new-to-old'}>
              {t('course.sort.newest')}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value={'date-old-to-new'}>
              {t('course.sort.oldest')}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value={'title-a-z'}>
              {t('course.sort.titleAsc')}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value={'title-z-a'}>
              {t('course.sort.titleDesc')}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
