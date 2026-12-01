import { queryOptions } from "@tanstack/react-query";
import { getSubmissionCount, getSubmissions } from "../submissions.service";

export const submissionsQuery = (lectureId: number, assignmentId: number) =>
  queryOptions({
    queryKey: ['submissions', lectureId, assignmentId],
    queryFn: async () => getSubmissions(lectureId, assignmentId, undefined, false, false)
});

export const submissionsCountQuery = (lectureId: number, assignmentId: number) =>
  queryOptions({
    queryKey: ['submissionCount', lectureId, assignmentId],
    queryFn: async () => {
      const res = await getSubmissionCount(lectureId, assignmentId);
      return res.submission_count;
    }
});