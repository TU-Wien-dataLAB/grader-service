import React, { useMemo, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Eye,
  History,
  LoaderCircle,
  LucideIcon,
  TriangleAlert
} from 'lucide-react';
import type {
  ColumnFiltersState,
  OnChangeFn,
  RowSelectionState
} from '@tanstack/react-table';
import { Button } from '../../../shadcn-components/ui/button';
import {
  NestedTable,
  expanderColumn,
  selectColumn,
  RowCheckbox
} from '../../ui/nested-table';
import type { DataTableColumnDef } from '../../ui/nested-table';
import { Submission } from '../../../../model/submission';
import { SubmissionDetailsDialog } from './submission-details-dialog';
import { toSubmissionRows } from './utils';
import { FeedbackStatus } from '../../../../model/feedbackStatus';
import { AutoStatus } from '../../../../model/autoStatus';
import { SubmissionLogsDialog } from './submission-logs';

/* row  */

export type SubmissionRow = {
  id: string;
  studentName: string;
  label?: string;
  score?: number;
  gradingStatus?: AutoStatus;
  feedbackStatus?: FeedbackStatus;
  submission?: Submission;
  subRows?: Array<SubmissionRow>;
};

const StatusLabel = ({
  icon: Icon,
  className,
  label
}: {
  icon: LucideIcon;
  className: string;
  label: string;
}) => (
  <span className="flex items-center gap-2">
    <Icon className={`size-4 ${className}`} />
    {label}
  </span>
);

const tone = {
  success: 'text-[#6A9816]',
  warning: 'text-[#C77700]',
  error: 'text-[#DC182C]',
  neutral: 'text-gray-500',
  progress: 'text-[#006699] animate-spin'
};

const gradingLabel: Record<AutoStatus, React.ReactNode> = {
  pending: (
    <StatusLabel icon={Clock} className={tone.neutral} label="Pending" />
  ),
  grading_failed: (
    <StatusLabel
      icon={CircleAlert}
      className={tone.error}
      label="Grading failed"
    />
  ),
  automatically_graded: (
    <StatusLabel icon={CircleCheck} className={tone.success} label="Graded" />
  ),
  not_graded: (
    <StatusLabel
      icon={CircleDashed}
      className={tone.neutral}
      label="Not graded"
    />
  )
};

const feedbackLabel: Record<FeedbackStatus, React.ReactNode> = {
  not_generated: (
    <StatusLabel
      icon={CircleDashed}
      className={tone.neutral}
      label="No Feedback"
    />
  ),
  generated: (
    <StatusLabel
      icon={CircleCheck}
      className={tone.success}
      label="Generated"
    />
  ),
  generating: (
    <StatusLabel
      icon={LoaderCircle}
      className={tone.progress}
      label="Generating"
    />
  ),
  generation_failed: (
    <StatusLabel
      icon={CircleAlert}
      className={tone.error}
      label="Generation failed"
    />
  ),
  feedback_outdated: (
    <StatusLabel
      icon={TriangleAlert}
      className={tone.warning}
      label="Feedback outdated"
    />
  )
};

type ColumnHandlers = {
  onViewDetails: (row: SubmissionRow) => void;
  onViewLogs?: (row: SubmissionRow) => void;
};

const getColumns = ({
  onViewDetails,
  onViewLogs
}: ColumnHandlers): Array<DataTableColumnDef<SubmissionRow>> => [
  expanderColumn<SubmissionRow>(),
  selectColumn<SubmissionRow>(),
  {
    accessorKey: 'studentName',
    header: 'Name',
    filterFn: 'filterFn_includesString',
    cell: ({ row, getValue }) => (
      <div className={row.depth > 0 ? 'flex items-center gap-6' : ''}>
        {row.depth > 0 && <RowCheckbox row={row} />}
        <span className="truncate">
          {row.depth > 0 ? row.original.label : getValue<string>()}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'score',
    header: 'Final score',
    enableGlobalFilter: false,
    cell: ({ row, getValue }) => {
      if (row.original.submission === undefined) return null;
      const score = getValue<number | undefined>() || 0;
      return score === undefined ? null : `${score.toFixed(2)}`;
    }
  },
  {
    accessorKey: 'gradingStatus',
    header: 'Auto Grading',
    enableGlobalFilter: true,
    filterFn: 'filterFn_includesString',
    cell: ({ getValue }) => {
      const grading = getValue<AutoStatus | undefined>();
      return grading ? gradingLabel[grading] : null;
    }
  },
  {
    accessorKey: 'feedbackStatus',
    header: 'Feedback',
    enableGlobalFilter: true,
    filterFn: 'filterFn_includesString',
    cell: ({ getValue }) => {
      const feedbackStatus = getValue<FeedbackStatus>();
      return feedbackStatus ? feedbackLabel[feedbackStatus] : null;
    }
  },
  {
    id: 'actions',
    header: 'Actions',
    enableGlobalFilter: false,
    cell: ({ row }) =>
      row.original.submission === undefined ? null : (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            title="View submission details"
            aria-label="View submission details"
            onClick={() => onViewDetails(row.original)}
            ml-1
          >
            <Eye color="#006699" className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="View logs"
            aria-label="View logs"
            onClick={() => onViewLogs?.(row.original)}
          >
            <History color="#006699" className="size-4" />
          </Button>
        </div>
      )
  }
];

// table

type TTableProps = {
  submissions: Array<Submission> | null;
  search?: string;
  setSearch: (val: string) => void;
  rowSelection: RowSelectionState;
  onRowSelectionChange: OnChangeFn<RowSelectionState>;
  columnFilters: ColumnFiltersState;
};

const SubmissionsDataTable = ({
  submissions,
  search,
  setSearch,
  rowSelection,
  onRowSelectionChange,
  columnFilters
}: TTableProps) => {
  const [selected, setSelected] = useState<number | null>(null);
  const [openViewDetail, setOpenViewDetail] = useState<boolean>(false);
  const [openViewLogs, setOpenViewLogs] = useState<boolean>(false);

  const data = useMemo(() => toSubmissionRows(submissions), [submissions]);

  const columns = useMemo(
    () =>
      getColumns({
        onViewDetails: row => {
          setSelected(row.submission.id ?? null);
          setOpenViewDetail(true);
        },
        onViewLogs: row => {
          setSelected(row.submission.id ?? null);
          setOpenViewLogs(true);
        }
      }),
    []
  );

  const handleCloseDialog = (type: 'view-details' | 'view-logs') => {
    if (type === 'view-details') setOpenViewDetail(false);
    if (type === 'view-logs') setOpenViewLogs(false);
    setSelected(null);
  };

  return (
    <div className="space-y-4 relative">
      <NestedTable
        columns={columns}
        data={data}
        getSubRows={row => row.subRows}
        getRowId={row => row.id}
        globalFilter={search}
        onGlobalFilterChange={setSearch}
        columnFilters={columnFilters}
        rowSelection={rowSelection}
        onRowSelectionChange={updater => {
          onRowSelectionChange(prev => {
            return typeof updater === 'function' ? updater(prev) : updater;
          });
        }}
        emptyMessage="No submissions match your filters."
      />

      {openViewDetail && (
        <SubmissionDetailsDialog
          submissionId={selected}
          onClose={() => handleCloseDialog('view-details')}
        />
      )}

      {openViewLogs && (
        <SubmissionLogsDialog
          submissionId={selected}
          onClose={() => handleCloseDialog('view-logs')}
        />
      )}
    </div>
  );
};

export default SubmissionsDataTable;
