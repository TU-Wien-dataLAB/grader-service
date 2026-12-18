// useAssignmentSubmit.ts
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { submitAssignment } from '../../../services/git.service';
import { useMutationStatus } from '../../../widget';
import { HTTPError } from '../../../services/request.service';

export function useAssignmentSubmit() {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const submitMutation = useMutation({
    mutationFn: (variables: { lectureId: number; assignmentId: number }) =>
      submitAssignment(variables.lectureId, variables.assignmentId),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['submissions', variables.lectureId, variables.assignmentId]
        }),
        queryClient.invalidateQueries({
          queryKey: [
            'submissionCount',
            variables.lectureId,
            variables.assignmentId
          ]
        }),
        queryClient.invalidateQueries({ 
          queryKey: ['assignments', 'upcoming'] 
        })
      ]);
      setStatus({
        status: 'success',
        message: 'Your submission was uploaded successfully.'
      });
    },
    onError: (error: HTTPError) =>
      setStatus({
        status: 'error',
        message: error?.message || 'Something went wrong. Please try again.'
      })
  });

  const handleSubmitAssignment = (lectureId: number, assignmentId: number) => {
    submitMutation.mutate({ lectureId, assignmentId });
  };

  return { handleSubmitAssignment, isSubmitting: submitMutation.isPending };
}