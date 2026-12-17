import { useQueries, useQuery } from '@tanstack/react-query';
import { Assignment } from '../../../model/assignment';
import {
  getStudentAssignmentStatus,
  StudentAssignmentStatus
} from '../../components/utils/student-assignment-status';
import { assignmentFilesQuery } from '../../../services/queries/files.queries';
import { submissionsQuery } from '../../../services/queries/submissions.queries';
import { lectureQuery } from '../../../services/queries/lectures.queries';
import { getHasDeadlinePassed } from '../../components/utils/deadline';

export function useStudentAssignmentStatus(
  lectureId: number,
  assignment: Assignment
): StudentAssignmentStatus {
    const { data: lecture } = useQuery(lectureQuery(lectureId));
    const { data: files, isPending: isFilesPending } = useQuery(
        assignmentFilesQuery(lectureId, assignment?.id, lecture?.code)
    );
    const { data: submissions, isPending: isSubmissionsPending } = useQuery(
        submissionsQuery(lectureId, assignment?.id)
    );

    return getStudentAssignmentStatus({ 
        isFilesPending,
        isSubmissionsPending,
        isFetched: (files?.length ?? 0) > 0,
        hasFeedback: submissions?.some((s) => s.feedback_status === 'generated') ?? false,
        hasSubmitted: (submissions?.length ?? 0) > 0,
        hasDeadlinePassed: getHasDeadlinePassed(assignment),
        newChanges: false,
    });
}

export function useStudentAssignmentStatuses(
  lectureId: number,
  assignments: Assignment[]
): Map<number, StudentAssignmentStatus> {
  const { data: lecture } = useQuery(lectureQuery(lectureId));

  const files = useQueries({
    queries: assignments.map(a =>
      assignmentFilesQuery(lectureId, a.id, lecture?.code)
    )
  });
  const submissions = useQueries({
    queries: assignments.map(a => submissionsQuery(lectureId, a.id))
  });

  return new Map(
    assignments.map((a, i) => [
      a.id,
      getStudentAssignmentStatus({
        isFilesPending: files[i].isPending,
        isSubmissionsPending: submissions[i].isPending,
        isFetched: (files[i].data?.length ?? 0) > 0,
        hasFeedback:
          submissions[i].data?.some(s => s.feedback_status === 'generated') ??
          false,
        hasSubmitted: (submissions[i].data?.length ?? 0) > 0,
        hasDeadlinePassed: getHasDeadlinePassed(a),
        newChanges: false
      })
    ])
  );
}