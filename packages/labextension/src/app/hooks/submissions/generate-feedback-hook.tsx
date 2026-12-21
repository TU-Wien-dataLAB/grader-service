import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { generateFeedback } from '../../../services/grading.service';
import { getErrorMessage } from '../../components/utils/error';

interface IUseGenerateFeedbackProps {
  lectureId: number;
  assignmentId: number;
  submissionId: number;
}

export const useGenerateFeedback = ({
  lectureId,
  assignmentId,
  submissionId
}: IUseGenerateFeedbackProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const mutateGenerateFeedback = useMutation({
    mutationFn: async () => {
      await generateFeedback(lectureId, assignmentId, submissionId);
    },
    onSuccess: () => {
      setStatus({
        message: 'You successfully generated a feedback!',
        status: 'success'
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

  return { mutateGenerateFeedback };
};
