import React, { useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "../../../shadcn-components/ui/dropdown-menu";
import { Button } from "../../../shadcn-components/ui/button";
import { EllipsisVertical } from "lucide-react";
import { Submission } from "../../../../model/submission";
import { getDateTimeFormatted } from "../../utils/utils";
import { ModaleDialog } from "./modale-dialog-student";
import { useSubmissionRestore } from "../../../hooks/submissions/submission-restore-hook";

interface RestoreDropdownStudent {
  submissions: Submission[];
  lectureId: number;
  assignmentId: number;
  onDelete?: (submission: Submission) => void;
}

export const RestoreDropdownStudent = ({ submissions, lectureId, assignmentId }: RestoreDropdownStudent) => {
    const [commitHash, setcommitHash] = useState<string | null>(null);
    
    const { handleRestoreSubmission } = useSubmissionRestore();

    return (
        <>
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger> 
                <Button variant="ghost">
                    <EllipsisVertical className="h-4 w-4 text-primary" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="gap-1.5" align="start">
                <DropdownMenuGroup >
                    {submissions?.map(s => 
                        <DropdownMenuItem
                            key={s.id}
                            onClick={e => {
                                e.stopPropagation(); 
                                setcommitHash(s.commit_hash);
                            }}
                        >
                            Restore {getDateTimeFormatted(s?.submitted_at)}
                        </DropdownMenuItem>
                    )}
                </DropdownMenuGroup>
            </DropdownMenuContent>
        </DropdownMenu>
        {commitHash !== null && (
            <ModaleDialog
                title="Restore"
                description="Are you sure you want to restore the assigment state to this submssion? All current changes will be deleted permanently. This does not restore a submission attempt."
                actionDescription= "Restore submission"
                doAction= {() => handleRestoreSubmission(lectureId, assignmentId, commitHash)}
                openDialog= {commitHash !== null}
                setOpenDialog= {open => { if (!open) setcommitHash(null); }}
            />
        )}
        </>
    );
}