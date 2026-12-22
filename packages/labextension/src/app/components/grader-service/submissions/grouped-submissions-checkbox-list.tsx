import React from 'react';
import { CornerDownRight } from 'lucide-react';
import { RowSelectionState } from '@tanstack/react-table';
import { Checkbox } from '../../../shadcn-components/ui/checkbox';
import { Label } from '../../../shadcn-components/ui/label';
import { Submission } from '../../../../model/submission';

interface IAssignmentGroupedCheckboxList {
  submissions: Submission[];
  groupName: string;
  rowSelection: RowSelectionState;
  onToggleSubmission: (id: number, checked: boolean) => void;
  onToggleGroup: (ids: number[], checked: boolean) => void;
}

const SubmissionGroupedCheckboxList = ({
  submissions,
  groupName,
  rowSelection,
  onToggleSubmission,
  onToggleGroup
}: IAssignmentGroupedCheckboxList) => {
  // Built from the received submissions, so the group checkbox only affects what is visible in the dialog.
  const ids = submissions
    .map(s => s.id)
    .filter((id): id is number => id !== undefined);

  const selectedCount = ids.filter(id => rowSelection[String(id)]).length;

  const groupChecked: boolean | 'indeterminate' =
    selectedCount === 0
      ? false
      : selectedCount === ids.length
        ? true
        : 'indeterminate';

  return (
    <div className="flex flex-col items-start w-full max-h-80">
      <div className="inline-flex min-h-8 items-start rounded-xs gap-2">
        <Checkbox
          checked={groupChecked}
          onCheckedChange={() => onToggleGroup(ids, groupChecked !== true)}
        />
        <Label>{groupName}</Label>
      </div>

      <ul className="w-full overflow-y-auto">
        {submissions.map((s, idx) => (
          <li key={s.id} className="flex min-h-8 items-center gap-2">
            <CornerDownRight className="size-4 text-border shrink-0" />
            <Checkbox
              checked={!!rowSelection[String(s.id)]}
              onCheckedChange={checked =>
                onToggleSubmission(s.id!, checked === true)
              }
            />
            <p className="text-secondary-background truncate">
              {`Submission ${idx + 1}`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SubmissionGroupedCheckboxList;
