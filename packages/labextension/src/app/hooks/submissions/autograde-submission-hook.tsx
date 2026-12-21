import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { autogradeSubmission } from '../../../services/grading.service';
import { getErrorMessage } from '../../components/utils/error';

interface IUseAutogradeSubmissionProps {
  lectureId: number;
  assignmentId: number;
  submissionId: number;
}

export const useAutogradeSubmission = ({
  lectureId,
  assignmentId,
  submissionId
}: IUseAutogradeSubmissionProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const mutateAutograde = useMutation({
    mutationFn: async () => {
      await autogradeSubmission(lectureId, assignmentId, submissionId);
    },
    onSuccess: () => {
      setStatus({
        message: 'You successfully autograded a submission!',
        status: 'success'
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

  return { mutateAutograde };
};
