import React, { useMemo } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from "../../shadcn-components/ui/tooltip";
import { Octagon, OctagonAlert } from 'lucide-react';
import { MoreTimeIcon } from '../../../assets/more-time-icon';
import { getFinalDeadline, getHasDeadlinePassed, getIsInLateSubmissionPeriod } from '../utils/deadline';
import { Assignment } from '../../../model/assignment';


export const DeadlineIcon = ({ assignment }: { assignment: Assignment}) => {
    const hasDeadlinePassed = useMemo(
        () => getHasDeadlinePassed(assignment),
        [assignment?.settings?.deadline, assignment?.settings?.late_submission]
    );
    const isInLateSubmission = useMemo(
        () => getIsInLateSubmissionPeriod(assignment),
        [assignment?.settings?.deadline, assignment?.settings?.late_submission]
    );

    const finalDeadline = getFinalDeadline(assignment);

    return (
        <div>
        {hasDeadlinePassed && (
                <Tooltip>
                <TooltipTrigger>
                        <span className="relative inline-flex size-4">
                        <Octagon className="absolute inset-0 size-4 fill-red-500 text-red-500" />
                        <OctagonAlert className="absolute inset-0 size-4 text-card [&>path:last-child]:stroke-red-500" />
                        </span>                      
                    </TooltipTrigger>
                <TooltipContent>Deadline over</TooltipContent>
                </Tooltip>
        )}
        {isInLateSubmission && (
            <Tooltip>
                <TooltipTrigger>
                    <MoreTimeIcon className="relative right-0 top-0 size-4 text-primary"/>
                </TooltipTrigger>
                <TooltipContent>
                    Late Submission: {finalDeadline.format('DD.MM.YYYY HH:mm')}
                </TooltipContent>
            </Tooltip>
        )
        }
        </div>
    );
}