import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RowSelectionState } from '@tanstack/react-table';
import { useMutationStatus } from '../../../widget';
import { autogradeSubmission } from '../../../services/grading.service';
import { getErrorMessage } from '../../components/utils/error';
import { getSelectedIds } from '../../components/utils/id-selection';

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
    mutationFn: (submissionId: number) =>
      autogradeSubmission(lectureId, assignmentId, submissionId),
    onSuccess: () => {
      setStatus({
        message:
          'Submission sent for autograding. The result will appear once grading is done.',
        status: 'success'
      });
    },
    onError: (error: unknown) => {
      setStatus({
        message: getErrorMessage(
          error,
          'Failed to autograde. Please try again.'
        ),
        status: 'error'
      });
    }
  });

  const handleAutograde = (submissionId: number) =>
    mutateAutograde
      .mutateAsync(submissionId)
      .then(() =>
        queryClient.invalidateQueries({
          queryKey: ['submission', lectureId, assignmentId, submissionId]
        })
      )
      .catch(() => {
        // error message is already shown by onError
      });

  const handleAutogradeMultiple = async (rowSelection: RowSelectionState) => {
    await Promise.allSettled(
      getSelectedIds(rowSelection).map(id => mutateAutograde.mutateAsync(id))
    );
    queryClient.invalidateQueries({
      queryKey: ['submissions', lectureId, assignmentId]
    });
  };

  return { handleAutograde, handleAutogradeMultiple };
};
