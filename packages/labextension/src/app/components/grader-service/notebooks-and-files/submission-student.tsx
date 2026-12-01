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
import { getProperties } from "../../../../services/submissions.service";
import { GradeBook } from "../../../../services/gradebook.service";
import { SubmissionFeedback } from "./submission-feedback";
import { assignmentQuery } from "../../../../services/queries/assignments.queries";

function SubmissionScoreTooltip({
  submission,
  lectureId,
  assignmentId
}: {
  submission: Submission;
  lectureId: number;
  assignmentId: number;
}) {

  const { data: extraCredit = 0, isPending } = useQuery({
    queryKey: ['submissionProperties', lectureId, assignmentId, submission.id],
    queryFn: async () => {
      const properties = await getProperties(lectureId, assignmentId, submission.id);
      return new GradeBook(properties).getExtraCredits();
    },
    enabled: submission.feedback_status !== 'not_generated'
  });
  
  const formatScore = (value?: number | null): string => {
    const n = Number.isFinite(value) ? Math.abs(value as number) : 0;
    return n.toFixed(2).padStart(6, '0'); 
  };
  const lateDeduction = submission.score - submission.grading_score;

  return (
    <TooltipContent align="end">
      <div className="flex flex-col gap-1">
        <div>+ {isPending ? '…' : formatScore(submission.grading_score - extraCredit)} Points</div>
        {extraCredit !== 0 && (<div>+ {isPending ? '…' : formatScore(extraCredit)} Extra Credits</div>)}
        {lateDeduction !== 0 && (<div>– {formatScore(lateDeduction)} Late Submission</div>)}
        <hr className="my-1 border-t border-current opacity-30" />
        <div className="font-bold">
          = {isPending ? '…' : formatScore(submission.score)} Total Score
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

  const { data: assignment } = useQuery(assignmentQuery(lectureId, assignmentId));
  const hasDeadlinePassed = getHasDeadlinePassed(assignment);

  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { handleDeleteSubmission } =
    useAssignmentSubmissionDelete();

  const confirmDelete = () => {
    if (deleteId === null) return;
    handleDeleteSubmission(lectureId, assignmentId, deleteId);
    setDeleteId(null);
  };

  const [openItems, setOpenItems] = useState<string[]>([]);
  const closeItem = (id: number) =>
    setOpenItems((prev) => prev.filter((v) => v !== String(id)));

  return (
    <>
    <Accordion 
      className="w-full"
      value={openItems}
      onValueChange={setOpenItems}
    >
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
              <span className="ml-auto">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <span className="inline-flex flex-row gap-2 text-[#6A9816] dark:text-[#7AAE19]" />
                    }
                  >
                    <StarIcon className="h-4 w-4 fill-[#6A9816] dark:fill-[#7AAE19]" />
                    {s.score}/{assignment?.points} Points
                  </TooltipTrigger>
                  <SubmissionScoreTooltip
                    submission={s}
                    lectureId={lectureId}
                    assignmentId={assignmentId}
                  />
                </Tooltip>

              </span>
              </>
            )}
          </AccordionTrigger>
          <AccordionContent className="pt-2">
            {s.feedback_status === "generated" && (
              <SubmissionFeedback
                lectureId={lectureId}
                assignmentId={assignmentId}
                submission={s}
                onError={() => closeItem(s.id)}
              />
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