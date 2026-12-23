import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { autogradeSubmission } from '../../../services/grading.service';
import { getErrorMessage } from '../../components/utils/error';
import { RowSelectionState } from '@tanstack/react-table';

interface IUseAutogradeSubmissionProps {
  lectureId: number;
  assignmentId: number;
}

export const useAutogradeSubmission = ({
  lectureId,
  assignmentId
}: IUseAutogradeSubmissionProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const mutateAutograde = useMutation({
    mutationFn: async (submissionId: number) => {
      await autogradeSubmission(lectureId, assignmentId, submissionId);
    },
    onSuccess: (_, submissionId) => {
      setStatus({
        message: 'You successfully autograded a submission!',
        status: 'success'
      });
      queryClient.invalidateQueries({
        queryKey: ['submissions', lectureId, assignmentId]
      });
      queryClient.invalidateQueries({
        queryKey: ['submission', lectureId, assignmentId, submissionId]
      });
    },
    onError: (error: unknown) => {
      setStatus({
        message: getErrorMessage(
          error,
          'Failed to autograde. Please, try again!'
        ),
        status: 'error'
      });
    }
  });

  const handleAutograde = (submissionId: number) =>
    mutateAutograde.mutate(submissionId);

  const handleAutogradeMultiple = (submissionIds: RowSelectionState) =>
    Object.keys(submissionIds).forEach(id => handleAutograde(Number(id)));

  return { handleAutograde, handleAutogradeMultiple };
};
