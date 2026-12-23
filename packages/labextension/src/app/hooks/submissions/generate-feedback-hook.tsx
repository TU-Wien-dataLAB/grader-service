import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { generateFeedback } from '../../../services/grading.service';
import { getErrorMessage } from '../../components/utils/error';
import { RowSelectionState } from '@tanstack/react-table';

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
    mutationFn: async (submissionId: number) => {
      await generateFeedback(lectureId, assignmentId, submissionId);
    },
    onSuccess: (_, submissionId) => {
      setStatus({
        message: 'You successfully generated a feedback!',
        status: 'success'
      });
      queryClient.invalidateQueries({
        queryKey: ['submissions', lectureId, assignmentId]
      });
      queryClient.invalidateQueries({
        queryKey: ['submission', lectureId, assignmentId, submissionId]
      });
    },
    onError: error => {
      setStatus({
        message: getErrorMessage(
          error,
          'Failed to generate a feedback. Please, try again!'
        ),
        status: 'error'
      });
    }
  });

  const handleGenerateFeedback = (submissionId: number) =>
    mutateGenerateFeedback.mutate(submissionId);

  const handleGenerateFeedbackMultiple = (submissionIds: RowSelectionState) =>
    Object.keys(submissionIds).forEach(id =>
      handleGenerateFeedback(Number(id))
    );

  return { handleGenerateFeedback, handleGenerateFeedbackMultiple };
};
