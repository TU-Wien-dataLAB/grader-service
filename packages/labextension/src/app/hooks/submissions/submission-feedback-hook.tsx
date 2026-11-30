import { useQuery } from '@tanstack/react-query';
import { pullFeedback } from '../../../services/git.service'; 
import { Submission } from '../../../model/submission';

export function useSubmissionFeedback(
  lectureId: number,
  assignmentId: number,
  submission: Submission
) {
  const query = useQuery({
    queryKey: ['feedback', lectureId, assignmentId, submission.id],
    queryFn: () => pullFeedback(lectureId, assignmentId, submission),
    staleTime: Infinity
  });

  return {
    feedback: query.data,
    isPending: query.isPending,
    isError: query.isError,
    isSuccess: query.isSuccess,
    refetch: query.refetch
  };
}