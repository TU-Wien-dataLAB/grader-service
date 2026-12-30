import { queryOptions } from '@tanstack/react-query';
import {
  exportGrades,
  getSubmission,
  getSubmissionLogs,
  getSubmissions
} from '../submissions.service';
import { pullSubmissionFiles, restoreSubmission } from '../git.service';
import { pullAutogradedOrOriginalFiles } from '../grading.service';

export const getAllSubmissions = (lectureId: number, assignmentId: number) =>
  queryOptions({
    queryKey: ['submissions', lectureId, assignmentId],
    queryFn: async () => getSubmissions(lectureId, assignmentId)
  });

export const getSubmissionById = (
  lectureId: number,
  assignmentId: number,
  submissionId: number
) =>
  queryOptions({
    queryKey: ['submission', lectureId, assignmentId, submissionId],
    queryFn: async () =>
      getSubmission(lectureId, assignmentId, submissionId, true)
  });

export const getPulledSubmissionFiles = (
  lectureId: number,
  assignmentId: number,
  submissionId: number
) =>
  queryOptions({
    queryKey: ['submissionFiles', lectureId, assignmentId, submissionId],
    queryFn: async () =>
      pullSubmissionFiles(lectureId, assignmentId, submissionId)
  });

export const getSubmissionLogsData = (
  lectureId: number,
  assignmentId: number,
  submissionId: number
) =>
  queryOptions({
    queryKey: ['submissionLogs', lectureId, assignmentId, submissionId],
    queryFn: async () =>
      getSubmissionLogs(lectureId, assignmentId, submissionId)
  });

export const restoreLatestSubmission = (
  lectureId: number,
  assignmentId: number,
  commitHash: string
) =>
  queryOptions({
    queryKey: ['latestSubmission', lectureId, assignmentId, commitHash],
    queryFn: async () => restoreSubmission(lectureId, assignmentId, commitHash),
    enabled: false
  });

export const exportSubmissionsData = (
  lectureId: number,
  filter: 'latest' | 'best' = 'best',
  format: 'json' | 'csv' = 'csv'
) =>
  queryOptions({
    queryKey: ['exportSubmissions', lectureId],
    queryFn: async () => exportGrades(lectureId, filter, format)
  });

export const getPulledAutogradedOrOriginalFiles = (
  lectureId: number,
  assignmentId: number,
  submissionId: number
) =>
  queryOptions({
    queryKey: [
      'autogradedOrOriginalFiles',
      lectureId,
      assignmentId,
      submissionId
    ],
    queryFn: async () =>
      pullAutogradedOrOriginalFiles(lectureId, assignmentId, submissionId)
  });
