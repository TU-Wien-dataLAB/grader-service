import React, { useEffect, useState } from 'react';
import SubmissionFiles from './submission-files';
import { ArrowLeft } from 'lucide-react';
import SubmissionDetailInfo from './submission-detail-info';
import { EmptyState } from '../../utils/empty-state';
import { EmptyIcon } from '../../../../assets/empty-icon';
import { Button } from '../../../shadcn-components/ui/button';
import { useNavigate, useParams } from 'react-router';
import {
  lectureBasePath,
  makeDirs,
  openInFileBrowser
} from '../../../../services/local-file.service';
import { useQuery } from '@tanstack/react-query';
import { useMutationStatus } from '../../../../widget';
import { SuccessBanner } from '../../ui/success-banner';
import { ErrorBanner } from '../../ui/error-banner';
import { assignmentQuery } from '../../../../services/queries/assignments.queries';
import { RestoreSubmissionDialog } from './restore-submission';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '../../../shadcn-components/ui/tooltip';
import { useEditSubmission } from '../../../hooks/submissions/edit-submission-hook';
import { lectureQuery } from '../../../../services/queries/lectures.queries';

const EditSubmission = () => {
  const params = useParams();
  const lectureId = Number(params.lid);
  const assignmentId = Number(params.aid);
  const submissionId = Number(params.sid);
  const navigate = useNavigate();
  const { data: lecture } = useQuery(lectureQuery(lectureId));
  const { status } = useMutationStatus();

  const {
    submission,
    path,
    files,
    anyChanged,
    refetchRestoreSubmission,
    createOrOverrideEditRepositoryMutation,
    pushSubmissionFilesMutation
  } = useEditSubmission({ lectureId, assignmentId, submissionId });

  const { data: assignment } = useQuery(
    assignmentQuery(lectureId, assignmentId)
  );
  const [openRestoreConfirmationDialog, setOpenRestoreConfirmationDialog] =
    useState<boolean>(false);

  const goToSubmissionsView = () => {
    navigate(`/lectures/${lectureId}/assignments/${assignmentId}`, {
      state: { activeTab: 'submissions' }
    });
  };

  useEffect(() => {
    if (!lecture?.code) {
      return;
    }
    const directoryNames = [
      lecture.code,
      'edit',
      String(assignmentId),
      String(submissionId)
    ];
    const openDirectory = async () => {
      await makeDirs(lectureBasePath, directoryNames);
      openInFileBrowser(path);
    };
    openDirectory();
  }, [lecture, assignmentId, submissionId, path]);

  return (
    <>
      <div
        className={
          'flex flex-col items-start gap-4 self-stretch p-6 w-full overflow-auto'
        }
      >
        <div className="flex gap-4 items-center w-full">
          <ArrowLeft
            onClick={goToSubmissionsView}
            className={'size-4 cursor-pointer text-primary'}
          />
          <h2 className={'text-2xl font-bold leading-[32px]'}>
            Edit submission
          </h2>
        </div>

        {status.status === 'success' && (
          <SuccessBanner message={status.message} />
        )}
        {status.status === 'error' && <ErrorBanner message={status.message} />}

        {submission && (
          <div className="w-full">
            <SubmissionDetailInfo
              submission={submission}
              assignment={assignment}
              isEditMode
            />
          </div>
        )}

        <div className="py-6 w-full">
          <div className="flex justify-between mb-2 w-full">
            <h3 className="text-xl font-bold mb-2">Submission</h3>
            {files && (
              <Button
                onClick={() => setOpenRestoreConfirmationDialog(true)}
                variant="outline"
              >
                Restore latest submission
              </Button>
            )}
          </div>
          {submission?.edited ? (
            <div>
              <SubmissionFiles files={files} isEditMode />
              <div className="flex flex-start gap-4 mt-4">
                <Tooltip>
                  <TooltipTrigger disabled={anyChanged}>
                    <Button
                      onClick={() => pushSubmissionFilesMutation.mutate()}
                      variant="default"
                      disabled={!anyChanged}
                    >
                      Replace submission
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    No changes have been made to the submission yet.
                  </TooltipContent>
                </Tooltip>

                <Button variant="outline" onClick={goToSubmissionsView}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-10 flex flex-col items-center">
              <EmptyState
                title={'No entries found'}
                icon={<EmptyIcon />}
                description={
                  'Start editing to load the submission and make changes.'
                }
              />
              <Button
                onClick={() => createOrOverrideEditRepositoryMutation.mutate()}
                className="w-fit"
                variant="default"
              >
                Start editing
              </Button>
            </div>
          )}
        </div>
      </div>

      {openRestoreConfirmationDialog && (
        <RestoreSubmissionDialog
          openDialog={openRestoreConfirmationDialog}
          setOpenDialog={setOpenRestoreConfirmationDialog}
          handleRestoreSubmission={refetchRestoreSubmission}
        />
      )}
    </>
  );
};

export default EditSubmission;
