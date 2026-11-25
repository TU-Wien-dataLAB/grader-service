import React, { useState } from "react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "../../../shadcn-components/ui/accordion";
import { TrashIcon } from "../../../../assets/trash-icon";
import { StarIcon } from "lucide-react";
import type { Submission } from "../../../../model/submission";
import { getDateTimeFormatted } from "../../utils/utils";
import { ModaleDialog } from "./modale-dialog-student";
import { FeedbackAssignmentBadge } from "../../ui/badges";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '../../../shadcn-components/ui/tooltip';
import { useAssignmentSubmissionDelete } from "../../../hooks/submissions/submission-delete-hook";
import { getHasDeadlinePassed } from "../../utils/deadline";
import { useQuery } from "@tanstack/react-query";
import { getAssignment } from "../../../../services/assignments.service";
import { useSubmissionExtraCredit } from "../../../hooks/submissions/submission-extra-credit-hook";
//import { pullFeedback } from "../../../../services/git.service";

{/* type Dir = { files: string[]; dirs: Record<string, Dir> };

const buildDir = (paths: string[]): Dir => {
  const root: Dir = { files: [], dirs: {} };
  for (const p of paths) {
    const parts = p.split("/");
    const name = parts.pop()!;
    let dir = root;
    for (const part of parts) dir = dir.dirs[part] ??= { files: [], dirs: {} };
    dir.files.push(name);
  }
  return root;
};

const renderDir = (dir: Dir, path = "", nested = false): React.ReactNode => (
  <>
    {dir.files.sort().map(name => (
      <div
        key={path + name}
        className={`flex flex-row bg-card pr-2 items-center w-full overflow-hidden ${
          nested ? "pt-2 pr-1.5" : "py-2"
        }`}
      >
        {nested ? (
          <>
            <SubfolderIcon className="h-4 w-4 mr-2" />
            <FilePresentIcon className="h-4 w-4 text-secondary-foreground mr-2" />
          </>
        ) : (
          <MenuBookIcon className="h-4 w-4 text-secondary-foreground mr-2" />
        )}
        <span className="text-sm text-secondary-foreground mr-1 truncate">{name}</span>
      </div>
    ))}
    {Object.entries(dir.dirs).map(([name, sub]) => (
      <div key={path + name} className="flex flex-col bg-card pr-1.5 py-2 w-full overflow-hidden">
        <div className="flex flex-row gap-2 items-center">
          <FolderIcon className="h-4 w-4 text-secondary-foreground fill-current" />
          <h3 className="text-sm text-secondary-foreground truncate">{name}</h3>
        </div>
        {renderDir(sub, `${path}${name}/`, true)}
      </div>
    ))}
  </>
);

const SubmissionFiles = ({ lectureId, assignmentId, submissionId }: {
  lectureId: number;
  assignmentId: number;
  submissionId: number;
}) => {
  const { data: data, isLoading, isError } = useQuery({
    queryKey: ['files', lectureId, assignmentId, submissionId],
    queryFn: () => getProperties(lectureId, assignmentId, submissionId),
  });

  if (isLoading) return <p className="text-sm">Loading...</p>;
  if (isError || !data) return <p>Failed to load files.</p>;
  console.log("data: ", data);

  return <>{renderDir(buildDir(data.extra_files))}</>;
};

*/}

function SubmissionScoreTooltip({
  submission,
  lectureId,
  assignmentId
}: {
  submission: Submission;
  lectureId: number;
  assignmentId: number;
}) {
  const { extraCredit, isLoading } = useSubmissionExtraCredit(
    lectureId,
    assignmentId,
    submission.id,
    submission.feedback_status !== 'not_generated'
  );

  return (
    <TooltipContent align="end">
      <div className="flex flex-col gap-1">
        <div>+ {submission.grading_score} Points</div>
        <div>+ {isLoading ? '…' : extraCredit} Extra Credits</div>
        <div>- {(1-submission.score_scaling)*(submission.grading_score/submission.score_scaling)} Late Submission</div>
        <hr className="my-1 border-t border-current opacity-30" />
        <div className="font-bold">
          = {isLoading ? '…' : submission.grading_score + extraCredit} Total Score
        </div>
      </div>
    </TooltipContent>
  );
}

interface SubmissionStudentProps {
  submissions: Submission[];
  lectureId: number;
  assignmentId: number;
  onDelete?: (submission: Submission) => void;
}

export const SubmissionStudent = ({ submissions, lectureId, assignmentId, onDelete }: SubmissionStudentProps) => {
  const sorted = [...submissions].sort(
    (a, b) => new Date(b.submitted_at ?? 0).getTime() - new Date(a.submitted_at ?? 0).getTime()
  );

  const { data: assignment } = useQuery({
      queryKey: ['assignment', lectureId, assignmentId],
      queryFn: async () => {
          const assignment = await getAssignment(lectureId, assignmentId);
          return assignment;
      },
  }); 
  const hasDeadlinePassed = getHasDeadlinePassed(assignment)

  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { handleDeleteSubmission } =
    useAssignmentSubmissionDelete();

  const confirmDelete = () => {
    if (deleteId === null) return;
    handleDeleteSubmission(lectureId, assignmentId, deleteId);
    setDeleteId(null);
  };

  {/* const handlePullFeedback = async (submission: Submission) => {
    try {
        await pullFeedback(lectureId, assignmentId, submission);
    } catch (err ){
      ({ message: 'Failed to pull Feedback!', status: 'error' });
    }
  }
    */}

  return (
    <>
    <Accordion className="w-full">
      {sorted.map(s => (
        <AccordionItem key={s.id} value={String(s.id)} disabled={s.feedback_status != "generated"}>
           <AccordionTrigger
              className="items-center data-disabled:opacity-100"
              iconToolTip={
                s.feedback_status === "not_generated"
                  ? "Feedback has not been generated yet"
                  : undefined
              }
              actionIcon={
                s.feedback_status === "not_generated" && !hasDeadlinePassed ? (
                  <TrashIcon />
                ) : undefined
              }
              actionLabel="Delete"
              onActionClick={(e) => {
                e.stopPropagation();
                setDeleteId(s.id);
              }}
            >
            {getDateTimeFormatted(s.submitted_at)}
            
            {s.feedback_status === "generated" && (
              <>
              <span className="inline-block no-underline">
                <FeedbackAssignmentBadge />
              </span>
              <div className="ml-auto">
                <Tooltip>
                  <TooltipTrigger>
                    <span className="inline-flex flex-row gap-2 text-[#6A9816] dark:text-[#7AAE19]">
                      <StarIcon className="h-4 w-4 fill-[#6A9816] dark:fill-[#7AAE19]" />
                      {s.grading_score}/{s.score} Points
                    </span>
                  </TooltipTrigger>
                  <SubmissionScoreTooltip
                    submission={s}
                    lectureId={lectureId}
                    assignmentId={assignmentId}
                  />
                </Tooltip>

              </div>
              </>
            )}
          </AccordionTrigger>
          
          
          <AccordionContent>
            {s.feedback_status === "generated" && (
              <div>
                <span>
                file.html
                </span>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>

      {deleteId !== null && (
        <ModaleDialog
          title="Delete"
          description="Are you sure you want to delete this submission? This action cannot be undone. Deleting a submission does not restore a submission attempt."
          actionDescription= "Delete submission"
          doAction= {confirmDelete}
          openDialog= {deleteId !== null}
          setOpenDialog= {open => { if (!open) setDeleteId(null); }}
        />
      )}
    </>
  );
};