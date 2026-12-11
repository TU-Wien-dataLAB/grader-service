export type StudentAssignmentStatus =
  | 'loading' | 'new' | 'no-submission' | 'changes'
  | 'feedback' | 'submitted' | 'fetched';

export interface StudentStatusInput {
  isFilesPending: boolean;
  isSubmissionsPending: boolean;
  isFetched: boolean;
  hasFeedback: boolean;
  hasSubmitted: boolean;
  hasDeadlinePassed: boolean;
  newChanges: boolean;
}

export function getStudentAssignmentStatus(
  input: StudentStatusInput
): StudentAssignmentStatus {
  if (input.isFilesPending || input.isSubmissionsPending) return 'loading';
  if (input.hasFeedback) return 'feedback';
  if (!input.hasSubmitted && input.hasDeadlinePassed) return 'no-submission';
  if (!input.isFetched) return 'new';
  if (input.newChanges) return 'changes';
  if (input.hasSubmitted) return 'submitted';
  return 'fetched';
}