import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { HTTPError } from '../../../services/request.service';
import { pullAssignment } from '../../../services/git.service';
import { RepoType } from '../../components/utils/repo-type';

export function useAssignmentPull() {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const pullMutation = useMutation({
    mutationFn: (variables: { lectureId: number; assignmentId: number }) =>
      pullAssignment(variables.lectureId, variables.assignmentId, RepoType.USER),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['files', variables.lectureId, variables.assignmentId]
      });
      setStatus({
        status: 'success',
        message: 'Notebooks & files have been fetched successfully.'
      });
    },
    onError: (error: HTTPError) =>
      setStatus({
        status: 'error',
        message: error?.message || 'Something went wrong. Please try again.'
      })
  });

  const handlePullAssignment = (lectureId: number, assignmentId: number) => {
    pullMutation.mutate({ lectureId, assignmentId });
  };

  return { handlePullAssignment, isPulling: pullMutation.isPending };
}