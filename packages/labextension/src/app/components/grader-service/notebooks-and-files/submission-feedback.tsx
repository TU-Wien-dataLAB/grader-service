import React from "react";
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
  submission
}: {
  lectureId: number;
  assignmentId: number;
  submission: Submission;
}) {

const { isSuccess } = useSubmissionFeedback(lectureId, assignmentId, submission);
console.log("isSuccess: ", isSuccess);

const { data: lecture } = useQuery(
    lectureQuery(lectureId)
);

//TODO: delete ones feedbackFIles get fetched
const mockFiles: IFile[] = [
  {
    name: 'notebook_feedback.html',
    path: `${lectureBasePath}${lecture?.code}/feedback/${assignmentId}/notebook_feedback.html`
  },
  {
    name: 'exercise_2_feedback.html',
    path: `${lectureBasePath}${lecture?.code}/feedback/${assignmentId}/exercise_2_feedback.html`
  },
  {
    name: 'notes.txt', 
    path: `${lectureBasePath}${lecture?.code}/feedback/${assignmentId}/notes.txt`
  }
] as IFile[];

const { data: feedbackFiles, isPending: isFilesPending, isError: isFilesError } = useQuery({
    queryKey: ['feedbackFiles', lectureId, assignmentId, submission.id],
    queryFn: () => {
        const files = getFiles(`${lectureBasePath}${lecture?.code}/feedback/${assignmentId}`);
        console.log("files: ", files);
        return mockFiles;
    },
    enabled: !!lecture?.code //&& isSuccess
});

    if (isFilesPending) return <Spinner />;
    if (isFilesError)
        return (
        <div className="flex items-center gap-2">
            <span>Failed to load feedback.</span>
        </div>
        );
        
    return <FeedbackView feedbackFiles={feedbackFiles} />; 
}