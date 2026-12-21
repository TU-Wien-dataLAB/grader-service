import React from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle
} from '../../../shadcn-components/ui/sheet';
import { Separator } from '../../../shadcn-components/ui/separator';
import { CustomBadge } from '../../ui/badges';
import SubmissionDetailInfo from './submission-detail-info';
import SubmissionFiles from './submission-files';
import { Button } from '../../../shadcn-components/ui/button';
import { useNavigate, useParams } from 'react-router';
import {
  getFiles,
  IFile,
  lectureBasePath
} from '../../../../services/local-file.service';
import { useQuery } from '@tanstack/react-query';
import {
  getPulledAutogradedOrOriginalFiles,
  getSubmissionById
} from '../../../../services/queries/submissions.query';
import { lectureQuery } from '../../../../services/queries/lectures.queries';
import { useMutationStatus } from '../../../../widget';
import { ErrorBanner } from '../../ui/error-banner';
import { SuccessBanner } from '../../ui/success-banner';
import { assignmentQuery } from '../../../../services/queries/assignments.queries';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '../../../shadcn-components/ui/tooltip';
import { useAutogradeSubmission } from '../../../hooks/submissions/autograde-submission-hook';
import { useGenerateFeedback } from '../../../hooks/submissions/generate-feedback-hook';

type SubmissionDetailsDialogProps = {
  submissionId: number;
  onClose: () => void;
};

export type TSubmissionDirectory = IFile & { content: IFile };

export const SubmissionDetailsDialog = ({
  submissionId,
  onClose
}: SubmissionDetailsDialogProps) => {
  const params = useParams();
  const lectureId = Number(params.lid);
  const assignmentId = Number(params.aid);
  const navigate = useNavigate();
  const { status } = useMutationStatus();
  const { data: lecture } = useQuery(lectureQuery(lectureId));
  const { data: assignment } = useQuery(
    assignmentQuery(lectureId, assignmentId)
  );
  const { mutateAutograde } = useAutogradeSubmission({
    lectureId,
    assignmentId,
    submissionId
  });
  const isSubmissionFilesPulled = useQuery(
    getPulledAutogradedOrOriginalFiles(lectureId, assignmentId, submissionId)
  );

  const goToEditSubmission = () => {
    navigate(
      `/lectures/${lectureId}/assignments/${assignmentId}/submissions/${submissionId}/edit`
    );
  };

  const path =
    lecture && assignmentId
      ? `${lectureBasePath}${lecture.code}/manualgrade/${assignmentId}/${submissionId}`
      : null;

  const { data: files = [] } = useQuery<(IFile | TSubmissionDirectory)[]>({
    queryKey: ['submissionFiles', path, isSubmissionFilesPulled.status],
    queryFn: () => getFiles(path),
    enabled: !!path && isSubmissionFilesPulled.status === 'success'
  });

  const { data: submission } = useQuery(
    getSubmissionById(lectureId, assignmentId, submissionId)
  );

  const { mutateGenerateFeedback } = useGenerateFeedback({
    lectureId,
    assignmentId,
    submissionId
  });

  return (
    <Sheet
      open={submissionId !== null}
      onOpenChange={open => !open && onClose()}
    >
      <SheetContent
        side="right"
        className="w-1/2 min-w-[40rem] max-w-full sm:min-w-[100%] sm:max-w-full xl:min-w-[45rem] gap-0 overflow-y-auto bg-neutral-100 pb-6"
      >
        {submission && (
          <>
            <SheetHeader className="px-6 py-6">
              <SheetTitle className="text-2xl font-bold flex gap-4">
                <h3>Submission details</h3>
                {submission.edited && <CustomBadge type="edited" />}
              </SheetTitle>
            </SheetHeader>
            <Separator />
            {status.status === 'success' && (
              <div className="m-6">
                <SuccessBanner message={status.message} />
              </div>
            )}
            {status.status === 'error' && (
              <div className="m-6">
                <ErrorBanner message={status.message} />
              </div>
            )}
            <div className="px-6 text-base">
              <SubmissionDetailInfo
                submission={submission}
                assignment={assignment}
              />
              <div className="py-6">
                <div className="flex justify-between mb-2">
                  <h3 className="text-xl font-bold mb-2">Submission</h3>
                  <Button
                    onClick={() => mutateAutograde.mutate()}
                    variant="outline"
                  >
                    Autograde
                  </Button>
                </div>
                <div>
                  <SubmissionFiles files={files} />
                  <div className="flex flex-start gap-4 mt-4">
                    <Tooltip
                      disabled={
                        submission.auto_status == 'automatically_graded'
                      }
                    >
                      <TooltipTrigger>
                        <Button
                          disabled={
                            submission.auto_status !== 'automatically_graded'
                          }
                          onClick={() => mutateGenerateFeedback.mutate()}
                          variant="default"
                        >
                          Generate feedback
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        Autograde the submission to generate the feedback
                      </TooltipContent>
                    </Tooltip>

                    <Button variant="outline" onClick={goToEditSubmission}>
                      Edit submission
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
