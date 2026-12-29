import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RowSelectionState } from '@tanstack/react-table';
import { useMutationStatus } from '../../../widget';
import { generateFeedback } from '../../../services/grading.service';
import { getErrorMessage } from '../../components/utils/error';
import { getSelectedIds } from '../../components/utils/id-selection';

interface IUseGenerateFeedbackProps {
  lectureId: number;
  assignmentId: number;
}

export const useGenerateFeedback = ({
  lectureId,
  assignmentId
}: IUseGenerateFeedbackProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const mutateGenerateFeedback = useMutation({
    mutationFn: (submissionId: number) =>
      generateFeedback(lectureId, assignmentId, submissionId),
    onSuccess: () => {
      setStatus({
        message:
          'Feedback requested. This may take a moment, and the status will update automatically.',
        status: 'success'
      });
    },
    onError: error => {
      setStatus({
        message: getErrorMessage(
          error,
          'Failed to generate feedback. Please try again.'
        ),
        status: 'error'
      });
    }
  });

  const handleGenerateFeedback = (submissionId: number) =>
    mutateGenerateFeedback
      .mutateAsync(submissionId)
      .then(() =>
        queryClient.invalidateQueries({
          queryKey: ['submission', lectureId, assignmentId, submissionId]
        })
      )
      .catch(() => {
        // error message is already shown by onError
      });

  const handleGenerateFeedbackMultiple = async (
    rowSelection: RowSelectionState
  ) => {
    await Promise.allSettled(
      getSelectedIds(rowSelection).map(id =>
        mutateGenerateFeedback.mutateAsync(id)
      )
    );
    queryClient.invalidateQueries({
      queryKey: ['submissions', lectureId, assignmentId]
    });
  };

  return { handleGenerateFeedback, handleGenerateFeedbackMultiple };
};
