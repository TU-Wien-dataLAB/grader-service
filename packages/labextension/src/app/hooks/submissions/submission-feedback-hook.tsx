import { useMutation } from '@tanstack/react-query';
import { pullFeedback } from '../../../services/git.service'; 
import { Submission } from '../../../model/submission';
import { queryClient, useMutationStatus } from '../../../widget';
import { HTTPError } from '../../../services/request.service';

export function useSubmissionFeedback(options?: { onError?: () => void }) {
  const { setStatus } = useMutationStatus();

  const pullMutation = useMutation({
    mutationFn: (variables: { lectureId: number, assignmentId: number, submission: Submission }) =>
      pullFeedback(variables.lectureId, variables.assignmentId, variables.submission),
    onSuccess: async(_data, variables) => {
      setStatus({
        status: 'success',
        message: 'Feedback has been fetched succesfully.'
      });
      await queryClient.invalidateQueries({
        queryKey: ['feedbackFiles', variables.lectureId, variables.assignmentId, variables.submission.id]
      });
    },
    onError: (error: HTTPError) => {
      setStatus({
        status: 'error',
        message: error?.message || 'Something went wrong. Please try again.'
      });
      options?.onError?.();
    }
  });

  const handlePullFeedback = (lectureId: number, assignmentId: number, submission: Submission) => {
    pullMutation.mutate({ lectureId, assignmentId, submission });
  };

  return { handlePullFeedback, isPulling: pullMutation.isPending, isSuccess: pullMutation.isSuccess};
}