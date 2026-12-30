import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../../shadcn-components/ui/dialog';
import { Button } from '../../../shadcn-components/ui/button';
import { useParams } from 'react-router';
import { Field } from '../../../shadcn-components/ui/field';
import { Label } from '../../../shadcn-components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../../../shadcn-components/ui/select';
import { RowSelectionState } from '@tanstack/react-table';
import { SUBMISSION_SYNC_LTI_FILTER_OPTIONS } from './static';
import SubmissionGroupedCheckboxList from './grouped-submissions-checkbox-list';
import { Submission } from '../../../../model/submission';
import { useSyncGradesWithLTI } from '../../../hooks/submissions/sync-with-lti-hook';

interface ISynchronizeGradesWithLTIProps {
  openDialog: boolean;
  setOpenDialog: React.Dispatch<React.SetStateAction<boolean>>;
  selectedSubmissions: RowSelectionState;
  onRowSelectionChange: React.Dispatch<React.SetStateAction<RowSelectionState>>;
  submissions: Submission[];
}

export const SynchronizeGradesWithLTIDialog = (
  props: ISynchronizeGradesWithLTIProps
) => {
  const params = useParams();
  const lectureId = Number(params.lid);
  const assignmentId = Number(params.aid);
  const [filter, setFilter] = useState<'latest' | 'best' | 'selection'>('best');
  // Ids that were selected at the moment the dialog opened.
  // The list is frozen so an unchecked item stays visible and can be re-checked.
  const [snapshotIds, setSnapshotIds] = useState<Set<string>>(new Set());
  const { synchronizeMutation } = useSyncGradesWithLTI({
    lectureId,
    assignmentId,
    onSettled: () => props.onRowSelectionChange
  });

  const selectedCount = Object.values(props.selectedSubmissions).filter(
    Boolean
  ).length;
  const hasSelection = selectedCount > 0;

  const handleSynchronize = () => {
    if (filter === 'selection') {
      synchronizeMutation.mutate({
        option: filter,
        // only ids that are actually still selected
        selected: Object.keys(props.selectedSubmissions)
          .filter(k => props.selectedSubmissions[k])
          .map(Number)
      });
    } else {
      synchronizeMutation.mutate({ option: filter });
    }
    props.setOpenDialog(false);
  };

  const setIds = (ids: number[], checked: boolean) =>
    props.onRowSelectionChange(prev => {
      const next = { ...prev };
      ids.forEach(id => {
        if (checked) next[String(id)] = true;
        else delete next[String(id)];
      });
      return next;
    });

  const toggleSubmission = (id: number, checked: boolean) =>
    setIds([id], checked);

  const toggleGroup = (ids: number[], checked: boolean) => setIds(ids, checked);

  // Only the submissions that were selected when the dialog opened, grouped by student
  const groups = useMemo(() => {
    const map = new Map<string, Submission[]>();
    props.submissions
      .filter(s => s.id !== undefined && snapshotIds.has(String(s.id)))
      .forEach(s => {
        const key = s.user_display_name ?? 'Unknown';
        map.set(key, [...(map.get(key) ?? []), s]);
      });
    return [...map.entries()];
  }, [props.submissions, snapshotIds]);

  const syncDisabled = filter === 'selection' && !hasSelection;

  useEffect(() => {
    if (props.openDialog) {
      setSnapshotIds(
        new Set(
          Object.keys(props.selectedSubmissions).filter(
            k => props.selectedSubmissions[k]
          )
        )
      );
    }
  }, [props.openDialog]);

  return (
    <Dialog open={props.openDialog} onOpenChange={props.setOpenDialog}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Synchronize grades with LTI</DialogTitle>
        </DialogHeader>
        <div className="p-6 flex flex-col gap-4">
          {filter === 'selection' && (
            <div className="flex flex-col gap-2 max-h-[40vh] overflow-y-auto">
              <p className="text-sm font-bold">
                Selected submissions ({selectedCount})
              </p>
              {groups.length === 0 && (
                <p className="text-sm text-border">No submissions selected.</p>
              )}
              {groups.map(([groupName, items]) => (
                <SubmissionGroupedCheckboxList
                  key={groupName}
                  groupName={groupName}
                  submissions={items}
                  rowSelection={props.selectedSubmissions}
                  onToggleSubmission={toggleSubmission}
                  onToggleGroup={toggleGroup}
                />
              ))}
            </div>
          )}
          <Field id={'select-field'}>
            <Label className="font-bold" htmlFor="filter">
              Filter *
            </Label>
            <Select
              name="filter"
              value={filter}
              items={SUBMISSION_SYNC_LTI_FILTER_OPTIONS}
              onValueChange={value =>
                setFilter(value as 'latest' | 'best' | 'selection')
              }
            >
              <SelectTrigger
                aria-placeholder="Choose an option"
                className={`bg-white ${!filter && 'border border-[#DC182C]'}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {SUBMISSION_SYNC_LTI_FILTER_OPTIONS.map(option => (
                    <SelectItem
                      disabled={option.value === 'selection' && !hasSelection}
                      key={option.value}
                      value={option.value}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button
            type={'button'}
            variant="default"
            interactive={false}
            disabled={syncDisabled}
            onClick={handleSynchronize}
          >
            Synchronize
          </Button>
          <Button
            type={'button'}
            variant={'outline'}
            onClick={() => props.setOpenDialog(false)}
            autoFocus
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
