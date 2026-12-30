import React from 'react';
import { Button } from '../../shadcn-components/ui/button';
import { ListFilter } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '../../shadcn-components/ui/dropdown-menu';
import { useTranslation } from 'react-i18next';

export interface IFilterOption<V extends string = string> {
  value: V;
  label: string;
}

export interface IFilterGroup {
  [category: string]: IFilterOption[];
}

interface IFilterLecturesButtonProps {
  className?: string;
  filterBy: string;
  setFilterBy: React.Dispatch<React.SetStateAction<string>>;
}

export const FilterLecturesButton = (props: IFilterLecturesButtonProps) => {
  const { t } = useTranslation();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            data-testid="filter-btn"
            variant={'link'}
            className={'p-2 justify-self-end underline'}
          >
            <ListFilter className={'text-primary size-4 justify-self-center'} />
            Filter
          </Button>
        }
      />
      <DropdownMenuContent align={'start'}>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Status</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => props.setFilterBy('active')}>
            {t('course.filter.status.active')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => props.setFilterBy('completed')}>
            {t('course.filter.status.completed')}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface IGroupedFilterButtonProps {
  allFilters: IFilterGroup[];
  activeFilters: Set<string>;
  toggle: (key: string, value: string, label: string) => void;
}

export const GroupedFilterButton = (props: IGroupedFilterButtonProps) => {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button variant={'link'} className={'p-1 justify-self-end'}>
            <ListFilter className={'text-primary size-5 justify-self-center'} />
            Filter
          </Button>
        }
      />
      <DropdownMenuContent align={'end'}>
        {props.allFilters &&
          props.allFilters.map(group =>
            Object.entries(group).map(([category, filterProperties]) => (
              <DropdownMenuGroup key={category}>
                <DropdownMenuLabel>{category}</DropdownMenuLabel>
                {filterProperties.map(filter => (
                  <DropdownMenuCheckboxItem
                    key={`${category}:${filter.value}:${filter.label}`}
                    checked={props.activeFilters.has(
                      `${category}:${filter.value}:${filter.label}`
                    )}
                    onCheckedChange={() =>
                      props.toggle(category, filter.value, filter.label)
                    }
                  >
                    {filter.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            ))
          )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface IFilterFilesButtonProps {
  allFileTypes: string[];
  checkedFileTypes: string[];
  setFileTypes: React.Dispatch<React.SetStateAction<string[]>>;
}

export const FilterFilesButton = (props: IFilterFilesButtonProps) => {
  const handleCheckedChange = (fileType: string) => {
    if (props.checkedFileTypes.includes(fileType)) {
      props.setFileTypes(prevState =>
        prevState.filter(type => type !== fileType)
      );
    } else {
      props.setFileTypes(prevState => [...prevState, fileType]);
    }
  };

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger>
        <Button variant={'link'} className={'p-1 justify-self-end'}>
          <ListFilter className={'text-primary size-5 justify-self-center'} />
          Filter
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel>File type</DropdownMenuLabel>
          {props.allFileTypes.map(fileType => (
            <DropdownMenuCheckboxItem
              key={fileType}
              checked={props.checkedFileTypes.includes(fileType)}
              onCheckedChange={() => handleCheckedChange(fileType)}
            >
              {fileType}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
