import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { HTTPError } from '../../../services/request.service';
import { deleteSubmission } from '../../../services/submissions.service';

export function useAssignmentSubmissionDelete() {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const deleteSubmissionMutation = useMutation({
    mutationFn: (variables: {
      lectureId: number;
      assignmentId: number;
      submissionId: number;
    }) =>
      deleteSubmission(
        variables.lectureId,
        variables.assignmentId,
        variables.submissionId
      ),
    onSuccess: async (_data, variables) => {
      queryClient.removeQueries({
        queryKey: [
          'files',
          variables.lectureId,
          variables.assignmentId,
          variables.submissionId
        ]
      });
      await queryClient.invalidateQueries({
        queryKey: ['submissions', variables.lectureId, variables.assignmentId]
      });
      await queryClient.invalidateQueries({ 
          queryKey: ['assignments', 'upcoming'] 
      });
      setStatus({
        status: 'success',
        message: 'The submission was deleted successfully.'
      });
    },
    onError: (error: HTTPError) =>
      setStatus({
        status: 'error',
        message: error?.message || 'Something went wrong. Please try again.'
      })
  });

  const handleDeleteSubmission = (
    lectureId: number,
    assignmentId: number,
    submissionId: number
  ) => {
    deleteSubmissionMutation.mutate({ lectureId, assignmentId, submissionId });
  };

  return {
    handleDeleteSubmission,
    isDeletingSubmission: deleteSubmissionMutation.isPending
  };
}