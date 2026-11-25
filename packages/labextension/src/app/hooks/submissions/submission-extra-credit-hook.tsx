import { useQuery } from '@tanstack/react-query';
import { getProperties } from '../../../services/submissions.service'; 
import { GradeBook } from '../../../services/gradebook.service';

export function useSubmissionExtraCredit(
  lectureId: number,
  assignmentId: number,
  submissionId: number,
  enabled = true
) {
  const query = useQuery({
    queryKey: ['submissionProperties', lectureId, assignmentId, submissionId],
    queryFn: () => getProperties(lectureId, assignmentId, submissionId),
    enabled,
    select: (properties) => new GradeBook(properties).getExtraCredits()
  });

  return {
    extraCredit: query.data ?? 0,
    isLoading: query.isPending && query.fetchStatus !== 'idle',
    isError: query.isError
  };
}