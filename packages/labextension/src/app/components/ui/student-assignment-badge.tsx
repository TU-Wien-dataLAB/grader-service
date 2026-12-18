import React from 'react';
import { StudentAssignmentStatus } from "../utils/student-assignment-status";
import { ChangesAssignmentBadge, FeedbackAssignmentBadge, FetchedBadge, NewAssignmentBadge, NoSubmissionAssignmentBadge, SubmittedBadge } from "./badges";


export function StudentAssignmentBadge({
  status,
  className
}: {
  status: StudentAssignmentStatus;
  className?: string;
}) {
  switch (status) {
    case 'new': return <NewAssignmentBadge className={className} />;
    case 'no-submission': return <NoSubmissionAssignmentBadge className={className} />;
    case 'changes': return <ChangesAssignmentBadge className={className} />;
    case 'feedback': return <FeedbackAssignmentBadge className={className} />;
    case 'submitted': return <SubmittedBadge className={className} />;
    case 'fetched': return <FetchedBadge className={className} />;
    default: return null;
  }
}