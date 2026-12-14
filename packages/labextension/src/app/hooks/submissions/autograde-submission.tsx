import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useMutationStatus } from '../../../widget';
import { useParams } from 'react-router';
import { autogradeSubmission } from '../../../services/grading.service';

export const useAutogradeSubmission = () => {
  const params = useParams();
  const lectureId = Number(params.lid);
  const assignmentId = Number(params.aid);
  const submissionId = Number(params.sid);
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
        queryKey: ['submissionById', submissionId]
      });
    },
    onError: () => {
      setStatus({
        message: 'Failed to autograde. Please, try again!',
        status: 'error'
      });
    }
  });

  return { mutateAutograde };
};
