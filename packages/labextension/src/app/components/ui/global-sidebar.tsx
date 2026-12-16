import { useQuery } from '@tanstack/react-query';
import { activeInstructorLecturesQuery } from '../../../services/queries/lectures.queries';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar
} from '../../shadcn-components/ui/sidebar';
import { Link, useLocation } from 'react-router';
import {
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '../../shadcn-components/ui/button';
import React, { useMemo } from 'react';
import { Separator } from '../../shadcn-components/ui/separator';
import {
  Collapsible,
  CollapsibleTrigger
} from '../../shadcn-components/ui/collapsible';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../../shadcn-components/ui/select';
import {
  ToggleGroup,
  ToggleGroupItem
} from '../../shadcn-components/ui/toggle-group';
import { LogoWithText } from '../../../assets/logo-with-text';
import { Logo } from '../../../assets/logo';
import { UserPermissions } from '../../../services/permission.service';
import { SchoolHatIcon } from '../../../assets/school-hat-icon';
import { EyeFilled, PencilFilled } from '../../../assets/filled-eye-pencil-icon';
import { cn } from '../../lib/utils';

export const GlobalSidebar = () => {
  const { data: fetchedLectures } = useQuery(activeInstructorLecturesQuery());
  const location = useLocation();
  const lectures = useMemo(() => {
    return fetchedLectures?.map(lecture => ({
      ...lecture,
      isActive: location.pathname.startsWith(`/lectures/${lecture.id}`)
    }));
  }, [fetchedLectures, location.pathname]);

  const { state, toggleSidebar } = useSidebar();

  const languages = [
    {
      label: state === 'collapsed' ? 'EN' : 'English - EN',
      value: 'en'
    },
    { label: state === 'collapsed' ? 'DE' : 'Deustch - DE', value: 'de' }
  ];

  return (
    <Sidebar collapsible={'icon'} className={'h-full border-r-0!'}>
      <SidebarHeader className={'h-13.5 pl-0 group-data-[collapsible=icon]:px-0'}>
        <Link
          to={'/'}
          className={`flex h-full w-full items-center ${
            state === 'collapsed' ? 'justify-center' : 'justify-start px-2 '
          }`}
        >
          {state === 'collapsed' ? (
            <Logo className={'size-7'}></Logo>
          ) : (
            <LogoWithText className={'size-20'} />
          )}
        </Link>
      </SidebarHeader>
      <Separator className={'w-full'} />
      <SidebarContent>
        <SidebarGroup className={'p-0'}>
          <SidebarMenu>
            {lectures?.map(lecture => (
              <Collapsible key={lecture.id} className={'h-17.5'}>
                <SidebarMenuItem
                  key={lecture.id}
                  className={`${
                    lecture.isActive
                      ? 'bg-[#FAE2D5] dark:bg-[#E46E2E]'
                      : 'bg-input'
                  } h-17`}
                >
                  <CollapsibleTrigger
                    render={
                      <SidebarMenuButton
                        className={`${
                          state === 'collapsed'
                            ? 'justify-center'
                            : 'justify-start'
                        } h-full`}
                        tooltip={lecture.name}
                      />
                    }
                  >
                    <Link
                      to={`/lectures/${lecture.id}`}
                      className="overflow-hidden"
                    >
                      <div
                        className={`${
                          state === 'collapsed' ? 'flex-col' : 'flex-row'
                        } flex gap-2`}
                      >
                        <SchoolHatIcon className="size-8 self-center" />
                        <div className="flex flex-col overflow-hidden">
                          {state === 'expanded' && (
                            <div className="text-[16px] font-bold truncate">
                              {lecture.name}
                            </div>
                          )}
                          <div className="text-[12px]">{lecture.code}</div>
                        </div>
                      </div>
                    </Link>
                  </CollapsibleTrigger>
                </SidebarMenuItem>
                <Separator className={'w-full'} />
              </Collapsible>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className={'items-center w-full'}>
        <Select defaultValue={'en'} items={languages}>
          <SelectTrigger className={'w-full group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:*:data-[slot=select-value]:justify-center group-data-[collapsible=icon]:pl-0'}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="w-max min-w-(--anchor-width)">
            <SelectGroup>
              {languages.map(({ label, value }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {UserPermissions.hasElevatedPermissions() && (
          <ToggleGroup type={'single'} className={'rounded-xs w-full'}>
            {state === 'collapsed' ? (
              <>
                <ToggleGroupItem value={'instructor'} className={'rounded-r-none!'}>
                  <PencilFilled className={cn('size-4', 'fill-secondary')} />
                </ToggleGroupItem>
                <ToggleGroupItem value={'student'} variant={'outline'} className={'rounded-l-none!'}> 
                  <EyeFilled className={cn('size-4', 'fill-primary')} />
                </ToggleGroupItem>
              </>
            ) : (
              <>
                <ToggleGroupItem value={'instructor'} variant={'default'} className={'flex-1 rounded-r-none!'}>
                  Instructor View
                </ToggleGroupItem>
                <ToggleGroupItem value={'student'} variant={'outline'} className={'flex-1 rounded-l-none!'}>
                  Student View
                </ToggleGroupItem>
              </>
            )}
          </ToggleGroup>
        )}
        <Separator className={'data-[orientation=horizontal]:w-[calc(100%+1rem)]'} />
        <Button
          variant="link"
          onClick={() => toggleSidebar()}
          className="ml-auto"
        >
          {state === 'collapsed' ? (
            <ChevronRight className="size-4" />
          ) : (
            <>
              <div className="text-[12px] text-[#585858] dark:text-[#C4C4C4]">
                Collapse sidebar 
              </div>
              <ChevronLeft className="size-4 " />
            </>
          )}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
};
