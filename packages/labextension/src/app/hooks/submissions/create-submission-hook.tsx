import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { createSubmissionFiles } from '../../../services/git.service';

export type TSubmissionFields = {
  student: string;
  files: string[];
};

interface IUseCreateSubmissionProps {
  lectureId: number;
  assignmentId: number;
  onSuccess?: () => void;
}

export const useCreateSubmission = ({
  lectureId,
  assignmentId,
  onSuccess
}: IUseCreateSubmissionProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const createSubmissionMutation = useMutation({
    mutationFn: async (values: TSubmissionFields) => {
      await createSubmissionFiles(
        lectureId,
        assignmentId,
        values.student,
        values.files
      );
    },
    onSuccess: () => {
      setStatus({
        message: 'New submission has been successfully created.',
        status: 'success'
      });
      onSuccess?.();
      queryClient.invalidateQueries({
        queryKey: ['submissions', lectureId, assignmentId]
      });
    },
    onError: () => {
      setStatus({
        message: 'Something went wrong. Please try again.',
        status: 'error'
      });
    }
  });

  return { createSubmissionMutation };
};
