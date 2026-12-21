import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useMutationStatus } from '../../../widget';
import { lectureBasePath } from '../../../services/local-file.service';
import {
  createOrOverrideEditRepository,
  pushSubmissionFiles
} from '../../../services/git.service';
import { useFilesChanged } from '../../components/grader-service/submissions/use-files-status-hook';
import {
  getPulledSubmissionFiles,
  getSubmissionById,
  restoreLatestSubmission
} from '../../../services/queries/submissions.query';
import { collectPaths } from '../../components/grader-service/submissions/utils';
import { useAutogradeSubmission } from './autograde-submission-hook';
import { useFiles } from './get-uploaded-files-hook';
import { lectureQuery } from '../../../services/queries/lectures.queries';

interface IUseEditSubmissionProps {
  lectureId: number;
  assignmentId: number;
  submissionId: number;
}

export const useEditSubmission = ({
  lectureId,
  assignmentId,
  submissionId
}: IUseEditSubmissionProps) => {
  const queryClient = useQueryClient();
  const { setStatus } = useMutationStatus();
  const { data: lecture } = useQuery(lectureQuery(lectureId));
  const { data: submission } = useQuery(
    getSubmissionById(lectureId, assignmentId, submissionId)
  );

  const path = useMemo(
    () =>
      `${lectureBasePath}${lecture?.code}/edit/${assignmentId}/${submissionId}`,
    [lecture, assignmentId, submissionId]
  );
  const isPathReady = !!lecture;

  const { data: files = [], refetch: refetchFiles } = useFiles(path);
  const filePaths = useMemo(() => collectPaths(files), [files]);
  const { anyChanged, resetBaselines, clearBaselines } =
    useFilesChanged(filePaths);

  const { refetch: refetchPullFiles } = useQuery(
    getPulledSubmissionFiles(lectureId, assignmentId, submissionId)
  );
  const { refetch: refetchRestoreSubmission } = useQuery(
    restoreLatestSubmission(lectureId, assignmentId, submission?.commit_hash)
  );

  const clearBaselinesRef = useRef(clearBaselines);

  useEffect(() => {
    clearBaselinesRef.current = clearBaselines;
  }, [clearBaselines]);

  useEffect(() => {
    return () => clearBaselinesRef.current();
  }, []);

  const { mutateAutograde } = useAutogradeSubmission({
    lectureId,
    assignmentId,
    submissionId
  });

  const pushSubmissionFilesMutation = useMutation({
    mutationFn: async () => {
      await pushSubmissionFiles(lectureId, assignmentId, submission);
    },
    onSuccess: () => {
      setStatus({
        message: 'You successfully pushed submission files.',
        status: 'success'
      });
      mutateAutograde.mutate();
      resetBaselines();
      queryClient.invalidateQueries({
        queryKey: ['submissions', lectureId, assignmentId]
      });
      queryClient.invalidateQueries({
        queryKey: ['submission', lectureId, assignmentId, submissionId]
      });
      queryClient.invalidateQueries({
        queryKey: ['submissionFiles', lectureId, assignmentId, submissionId]
      });
    },
    onError: () => {
      setStatus({
        message: 'Failed to push submission files. Please, try again!',
        status: 'error'
      });
    }
  });

  const createOrOverrideEditRepositoryMutation = useMutation({
    mutationFn: async () => {
      await createOrOverrideEditRepository(
        lectureId,
        assignmentId,
        submissionId
      );
    },
    onSuccess() {
      queryClient.invalidateQueries({
        queryKey: ['submission', lectureId, assignmentId, submissionId]
      });
      refetchPullFiles().then(() => refetchFiles());
    }
  });

  return {
    submission,
    path,
    isPathReady,
    files,
    anyChanged,
    refetchRestoreSubmission,
    createOrOverrideEditRepositoryMutation,
    pushSubmissionFilesMutation
  };
};
