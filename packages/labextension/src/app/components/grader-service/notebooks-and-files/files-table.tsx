import React, { useMemo } from 'react';
import {
  DataTableColumnDef,
  expanderColumn,
  INDENT_STEP,
  NestedTable,
  selectColumn
} from '../../ui/nested-table/nested-table';
import { determineFileSize, getDate } from '../../utils/utils';
import {
  ColumnFiltersState,
  OnChangeFn,
  RowSelectionState
} from '@tanstack/react-table';
import { IFile, openInNewTab } from '../../../../services/local-file.service';
import { useQuery } from '@tanstack/react-query';
import { selectedDirQuery } from '../../../../services/queries/files.queries';
import { Button } from '../../../shadcn-components/ui/button';
import { EyeFilled, PencilFilled } from '../../../../assets/filled-eye-pencil-icon';

export type FileRow = {
  id: string;
  path: string;
  name: string; // should be presented on parents and children so search matches every row
  type: string;
  size: number;
  last_modified?: string; // only present on children
  actions?: boolean;
  subRows?: Array<FileRow>;
};

type TTableProps = {
  files: IFile[];
  rowSelection: RowSelectionState;
  onRowSelectionChange: OnChangeFn<RowSelectionState>;
  columnFilters: ColumnFiltersState;
  lectureId: number;
  assignmentId: number;
};
const COLUMN_WIDTHS: Record<string, string> = {
  expander: '3rem',
  select: '3rem',
  name: '35%',
  last_modified: '20%',
  type: '20%',
  size: '15%',
  actions: '10%'
};

const HIDE_ON_NARROW = ['last_modified', 'type', 'size', 'actions'];

export const FilesDataTable = (props: TTableProps) => {
  const { files, rowSelection, onRowSelectionChange, columnFilters } = props;

  const { data: selectedDir } = useQuery(
    selectedDirQuery(props.lectureId, props.assignmentId)
  );

  const handleOpenFile = async (filePath: string) => {
    await openInNewTab(filePath);
  };

  const columns = useMemo<Array<DataTableColumnDef<FileRow>>>(
    () => [
      expanderColumn<FileRow>(),
      selectColumn<FileRow>(),
      {
        accessorKey: 'name',
        header: 'Name',
        filterFn: 'filterFn_includesString',
        cell: ({ row, getValue }) => (
          <div style={{ paddingLeft: row.depth * INDENT_STEP }}>
            {getValue<string>()}
          </div>
        )
      },
      {
        accessorKey: 'last_modified',
        header: 'Last saved on',
        enableGlobalFilter: false,
        cell: ({ getValue, row }) => {
          const last_modified = getValue<string | undefined>();
          const date =
            last_modified === undefined
              ? undefined
              : getDate(new Date(last_modified));
          return (
            row.original.type !== 'directory' && date && <span>{date}</span>
          );
        }
      },
      {
        accessorKey: 'type',
        header: 'File type',
        enableGlobalFilter: false,
        filterFn: 'filterFn_valueInList',
        cell: ({ row }) => <span>{row.original.type}</span>
      },
      {
        accessorKey: 'size',
        header: 'File size',
        enableGlobalFilter: false,
        cell: ({ row }) => <span>{determineFileSize(row.original)}</span>
      },
      {
        id: 'actions',
        header: selectedDir === 'source' ? 'Edit' : 'View',
        enableGlobalFilter: false,
        cell: ({ row }) => {
          return (
            row.original.type !== 'directory' && (
              <Button
                variant={'link'}
                onClick={() => handleOpenFile(row.original.path)}
                className={'p-0 h-auto'}
              >
                {selectedDir === 'source' ? (
                  <PencilFilled className={'size-4 fill-primary'} />
                ) : (
                  <EyeFilled className={'size-4 fill-primary'} />
                )}
              </Button>
            )
          );
        }
      }
    ],
    [selectedDir]
  );

  // prepare table data
  const generateData = (files?: IFile[]): FileRow[] =>
    (files ?? []).map(file => ({
      id: file.path,
      path: file.path,
      name: file.name,
      type: file.type,
      last_modified: file.last_modified,
      size: file.size,
      subRows: file.type === 'directory' ? generateData(file.content) : []
    }));

  const data = useMemo(() => generateData(files), [files]);
  return (
    <NestedTable
      columns={columns}
      data={data}
      columnWidths={COLUMN_WIDTHS}
      getSubRows={row => row.subRows}
      getRowId={row => row.id}
      columnFilters={columnFilters}
      rowSelection={rowSelection}
      hideOnNarrow={HIDE_ON_NARROW}
      onRowSelectionChange={onRowSelectionChange}
    />
  );
};
