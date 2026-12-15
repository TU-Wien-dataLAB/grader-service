import { Lecture } from '../../../../model/lecture';
import { TableCell, TableRow } from '../../../shadcn-components/ui/table';
import { Button } from '../../../shadcn-components/ui/button';
import { ClipboardList, UserIcon } from 'lucide-react';
import { Link } from 'react-router';
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { getLectureUsers } from '../../../../services/lectures.service';
import { getAllAssignments } from '../../../../services/assignments.service';
import { IconTextInfo } from '../../ui/icon-text-info';
import { User } from '../../../../model/user';
import { EditLectureDialog } from './edit-lecture-dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '../../../shadcn-components/ui/tooltip';
import { highlightText } from '../../utils/utils';

export interface ILectureRow {
  lecture: Lecture;
  searchQuery?: string;
}

export const LectureRow = (props: ILectureRow) => {
  const lecture = props.lecture;

  const { data: users, isPending: isPendingUsers } = useQuery({
    queryKey: ['users', lecture.id],
    queryFn: async () => getLectureUsers(lecture.id, false)
  });

  const { data: assignments, isPending: isPendingAssignments } = useQuery({
    queryKey: ['assignments', lecture.id],
    queryFn: async () => getAllAssignments(lecture.id, false, false)
  });

  let students: User[] = [];
  if (!isPendingUsers) {
    students = users.students;
  }
  return (
    <TableRow
      key={lecture.id}
      className={`@max-xl:*:py-1 @max-xl:py-1 py-4 px-0 ${lecture.complete && 'text-border'} @max-xl:grid @max-xl:grid-cols-[15fr_25fr_15fr_15fr]`}
    >
      <TableCell className={'font-bold text-[16px] px-0 @max-xl:py-0'}>
        {highlightText(lecture.code, props.searchQuery)}
      </TableCell>
      <TableCell className="font-bold text-[16px] px-0 @max-xl:py-0">
        <Tooltip>
          <TooltipTrigger
            render={
              <span className="block max-w-50 truncate">
                {highlightText(lecture.name, props.searchQuery)}
              </span>
            }
          />
          <TooltipContent>
            <p>{lecture.name}</p>
          </TooltipContent>
        </Tooltip>
      </TableCell>
      <TableCell className="px-0 @max-xl:py-0">
        {!isPendingAssignments && (
          <IconTextInfo
            icon={
              <ClipboardList
                className={'fill-foreground size-5 text-background! self-center'}
              />
            }
            text={assignments.length.toString()}
          />
        )}
      </TableCell>
      <TableCell className="px-0 @max-xl:py-0">
        <IconTextInfo
          icon={
            <UserIcon
              className={'fill-foreground size-5 stroke-0 text-foreground! self-center'}
            />
          }
          text={students.length.toString()}
        />
      </TableCell>

      <TableCell className="px-0 @max-xl:justify-self-start @max-xl:py-0">
        <Link to={`/lectures/${lecture.id}`}>
          <Button className={'w-fit'}>Details</Button>
        </Link>
      </TableCell>
      <TableCell className="px-0 @max-xl:justify-self-start @max-xl:py-0">
        <EditLectureDialog lecture={lecture} iconClassName={'text-background'} />
      </TableCell>
    </TableRow>
  );
};
