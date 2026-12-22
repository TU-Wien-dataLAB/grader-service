import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { ltiSyncSubmissions } from '../../../services/submissions.service';
import { getErrorMessage } from '../../components/utils/error';

export type TSyncOption = 'latest' | 'best' | 'selection';

interface ISyncGradesVariables {
  option: TSyncOption;
  selected?: number[];
}

interface IUseSyncGradesWithLTIProps {
  lectureId: number;
  assignmentId: number;
  onSettled?: () => void;
}

export const useSyncGradesWithLTI = ({
  lectureId,
  assignmentId,
  onSettled
}: IUseSyncGradesWithLTIProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();

  const synchronizeMutation = useMutation({
    mutationFn: ({ option, selected }: ISyncGradesVariables) =>
      ltiSyncSubmissions(lectureId, assignmentId, option, selected),
    onSuccess: response => {
      const syncedPlatforms = response.synced_platforms;
      if (!syncedPlatforms.length) {
        setStatus({
          message:
            'No connected learning platform was available for grade sync',
          status: 'error'
        });
        return;
      }
      setStatus({
        message: syncedPlatforms
          .map(
            p =>
              `${p.platform}: Synced ${p.synced_user}/${p.syncable_users} users`
          )
          .join('; '),
        status: 'success'
      });
      queryClient.invalidateQueries({
        queryKey: ['submissions', lectureId, assignmentId]
      });
    },
    onError: error => {
      setStatus({
        message: getErrorMessage(
          error,
          'Failed to synchronize grades. Please, try again!'
        ),
        status: 'error'
      });
    },
    onSettled
  });

  return { synchronizeMutation };
};
