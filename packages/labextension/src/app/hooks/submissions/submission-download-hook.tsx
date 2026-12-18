import { useMutation } from '@tanstack/react-query';
import { useMutationStatus } from '../../../widget';
import { HTTPError } from '../../../services/request.service';
import { getFileDownloadUrl, IFile, triggerDownload } from '../../../services/local-file.service';

export function useAssignmentDownload() {
  const { setStatus } = useMutationStatus();

  const downloadMutation = useMutation({
    mutationFn: async (file: IFile) => {
      const url = await getFileDownloadUrl(file.path);
      triggerDownload(url, file.name);
    },
    onError: (error: HTTPError, file) =>
      setStatus({
        status: 'error',
        message: error?.message || `Failed to download ${file.name}!`
      })
  });

  const handleDownload = (file: IFile) => {
    downloadMutation.mutate(file);
  };

  return { handleDownload, isDownloading: downloadMutation.isPending };
}