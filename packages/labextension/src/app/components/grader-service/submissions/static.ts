export const SUBMISSION_FILTER_OPTIONS = [
  { value: 'best', label: 'Best submissions' },
  { value: 'latest', label: 'Latest submissions' }
] as const;

export const SUBMISSION_SYNC_LTI_FILTER_OPTIONS = [
  { value: 'best', label: 'Best submissions' },
  { value: 'latest', label: 'Latest submissions' },
  { value: 'selection', label: 'Selected submissions' }
] as const;

export const SUBMISSION_FORMAT_OPTIONS = [
  { value: 'csv', label: 'CSV' },
  { value: 'json', label: 'JSON' }
] as const;

export enum FEEDBACK_ENUM {
  generated = 'Feedback given',
  not_generated = 'No Feedback',
  generation_failed = 'Feedback failed',
  generating = 'Feedback pending',
  feedback_outdated = 'Feedback outdated'
}

export const SCORE_OPTIONS = Array.from({ length: 11 }, (_, i) => {
  const value = i / 10;
  return { label: value.toFixed(1), value };
});

export const TIMESTAMP_SPLIT = /(?=\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\])/;
