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
import { ChangesAssignmentBadge, FeedbackAssignmentBadge, NewAssignmentBadge, NoSubmissionAssignmentBadge } from '../../../ui/badges';
import { lectureQuery } from '../../../../../services/queries/lectures.queries';
import { getHasDeadlinePassed } from '../../../utils/deadline';
import { DeadlineIcon } from '../../../ui/deadline-icon';
import { getDateTime } from '../../../utils/utils';
import { assignmentFilesQuery } from '../../../../../services/queries/files.queries';
import { submissionsCountQuery, submissionsQuery } from '../../../../../services/queries/submissions.queries';

export interface IAssignment {
  key: React.Key;
  assignment: Assignment;
}

export const AssignmentCardStudent = (props: IAssignment) => {
    const params = useParams();

    const lectureId = Number(params.id);
    const { data: lecture } = useQuery(lectureQuery(lectureId));

    const { data: submissionCount = 0 } = useQuery(submissionsCountQuery(lectureId, props.assignment.id));
    const { data: submissions, isPending: isSubmissionsPending } = useQuery(submissionsQuery(lectureId, props.assignment.id));

    const feedbackStatus = submissions?.some(s => s.feedback_status === 'generated') ?? false;

    const { data: files, isPending: isFilesPending } = useQuery(assignmentFilesQuery(lectureId, props.assignment.id, lecture?.code));
    const isAssignmentFetched = files?.length > 0 || false;

    const badgeCase = () => {
        if (!isSubmissionsPending && getHasDeadlinePassed(props.assignment) && submissions.length === 0) {
            return <NoSubmissionAssignmentBadge/>;
        } 
        else if (!isFilesPending && !isAssignmentFetched) {
            return <NewAssignmentBadge/>;
        } else if (false) {
            return <ChangesAssignmentBadge/>;
        }else if (!isSubmissionsPending && feedbackStatus) {
            return <FeedbackAssignmentBadge/>;
        }
    }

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
          {badgeCase()}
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
