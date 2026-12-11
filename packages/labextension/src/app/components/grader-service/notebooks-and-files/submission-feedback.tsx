import React, { useEffect } from "react";
import { Spinner } from "../../../shadcn-components/ui/spinner";
import { Submission } from "../../../../model/submission";
import { useQuery } from "@tanstack/react-query";
import {  getFiles, IFile, lectureBasePath, openInNewTab } from "../../../../services/local-file.service";
import { Button } from "../../../shadcn-components/ui/button";
import { lectureQuery } from "../../../../services/queries/lectures.queries";
import { useSubmissionFeedback } from "../../../hooks/submissions/submission-feedback-hook";

function FeedbackView({ feedbackFiles }: { feedbackFiles?: IFile[] }) {
  const htmlFiles = (feedbackFiles ?? []).filter((f) =>
    f.name.toLowerCase().endsWith('.html')
  );

  if (htmlFiles.length === 0) {
    return <p className="text-sm">No feedback files found.</p>;
  }

  return (
    <ul className="flex flex-col gap-1">
      {htmlFiles.map((file) => (
        <li key={file.path}>
          <Button
            variant="link"
            className="h-auto p-0 text-sm text-secondary-foreground font-small underline focus:ring-0 focus:ring-offset-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            onClick={() => openInNewTab(file.path)}
          >
            {file.name}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function SubmissionFeedback({
  lectureId,
  assignmentId,
  submission,
  onError
}: {
  lectureId: number;
  assignmentId: number;
  submission: Submission;
  onError: () => void;
}) {

const { data: lecture } = useQuery(
    lectureQuery(lectureId)
);
const { handlePullFeedback, isPulling, isSuccess } = useSubmissionFeedback({ onError });

  useEffect(() => {
    handlePullFeedback(lectureId, assignmentId, submission);
  }, [lectureId, assignmentId, submission.id]);

console.log("isSuccess: ", isSuccess);

const { data: feedbackFiles, isPending: isFilesPending, isError: isFilesError } = useQuery({
    queryKey: ['feedbackFiles', lectureId, assignmentId, submission.id],
    queryFn: async () => (await getFiles(
      `${lectureBasePath}${lecture?.code}/feedback/${assignmentId}`
    )) ?? [],
    enabled: isSuccess && !!lecture?.code,
    gcTime: 0
});

  useEffect(() => {
    if (isFilesError) onError();
  }, [isFilesError]);

  if (isPulling || isFilesPending) return <Spinner />;
  return <FeedbackView feedbackFiles={feedbackFiles} />;
}