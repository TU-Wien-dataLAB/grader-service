import React from 'react';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../../../shadcn-components/ui/card';
import { Button } from '../../../../shadcn-components/ui/button';
import { Assignment } from '../../../../../model/assignment';
import { Link } from 'react-router';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DeadlineIcon } from '../../../ui/deadline-icon';
import { getDateTime } from '../../../utils/utils';
import { submissionsCountQuery } from '../../../../../services/queries/submissions.queries';
import { StudentAssignmentBadge } from '../../../ui/student-assignment-badge';
import { useStudentAssignmentStatus } from '../../../../hooks/assignment/student-assignment-status-hook';

export interface IAssignment {
  key: React.Key;
  assignment: Assignment;
}

export const AssignmentCardStudent = (props: IAssignment) => {
    const params = useParams();
    const lectureId = Number(params.lectureId);

    const { data: submissionCount = 0 } = useQuery(submissionsCountQuery(lectureId, props.assignment.id));

    const status = useStudentAssignmentStatus(lectureId, props.assignment);

  return  (
      <Card
        className={`flex self-stretch gap-0 row-span-1 col-span-1 p-0`}
      >
        <CardHeader
          className={`p-4 flex flex-col items-center}`}
        >
          <CardTitle className={'text-[18px] line-clamp-2'}>
            {props.assignment.name}
          </CardTitle>
          {status !== "fetched" && status !== "submitted" &&
            <StudentAssignmentBadge status={status} />
          }      
        </CardHeader>
        <CardContent
          className={`flex flex-col mt-auto gap-4 px-4`}
        >
          <div
            className={`grid grid-cols-2 gap-4`}
          >
            <div className={'flex flex-col items-start gap-2'}>
              <h6 className={'text-sm font-medium'}>Deadline</h6>
              <div className={'flex flex-row gap-2 items-center'}>
                {props.assignment.settings?.deadline
                  ? getDateTime(new Date(props.assignment.settings?.deadline))
                  : '-'}
                <DeadlineIcon 
                  assignment={props.assignment}
                />
              </div>
            </div>
            <div className={'flex flex-col gap-2 items-start'}>
                <h6 className={'text-sm font-medium'}>Submissions</h6>
                <h6>
                    {props.assignment.settings?.max_submissions
                    ? `${submissionCount}/${props.assignment.settings.max_submissions}`
                    : 'Unlimited'}                
                </h6>
            </div>
          </div>
        </CardContent>
        <CardFooter
          className={
            'items-start flex-col justify-end gap-4 self-stretch p-4'
          }
        >
            <Link to={`/student/lectures/${lectureId}/assignments/${props.assignment.id}`} className="block w-full">
                <Button className={'w-full cursor-pointer'}>
                    Go to assignment
                </Button>
            </Link>
        </CardFooter>
      </Card>
  );
};
