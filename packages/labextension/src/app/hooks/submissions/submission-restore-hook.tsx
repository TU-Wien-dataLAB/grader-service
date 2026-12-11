import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pullAssignment, restoreSubmission } from '../../../services/git.service';
import { RepoType } from '../../components/utils/repo-type';
import { useMutationStatus } from '../../../widget';
import { HTTPError } from '../../../services/request.service';

export function useSubmissionRestore() {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const resetMutation = useMutation({
    mutationFn: async (variables: {
      lectureId: number;
      assignmentId: number;
      commitHash: string;
    }) => {
      await restoreSubmission(
            variables.lectureId,
            variables.assignmentId,
            variables.commitHash,
        );
      await pullAssignment(
        variables.lectureId,
        variables.assignmentId,
        RepoType.USER
      );
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['files', variables.lectureId, variables.assignmentId]
      });
      setStatus({
        status: 'success',
        message: 'The submission was restored successfully.'
      });
    },
    onError: (error: HTTPError) =>
      setStatus({
        status: 'error',
        message: error?.message || 'Something went wrong. Please try again.'
      })
  });

  const handleRestoreSubmission = (lectureId: number, assignmentId: number, commitHash: string) => {
    resetMutation.mutate({ lectureId, assignmentId, commitHash });
  };

  return { handleRestoreSubmission, isResetting: resetMutation.isPending };
}
