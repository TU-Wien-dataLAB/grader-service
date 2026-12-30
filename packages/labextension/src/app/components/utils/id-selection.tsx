import { RowSelectionState } from '@tanstack/react-table';

export const getSelectedIds = (rowSelection: RowSelectionState): number[] =>
  Object.keys(rowSelection)
    .filter(id => rowSelection[id])
    .map(Number)
    .filter(id => !Number.isNaN(id));
