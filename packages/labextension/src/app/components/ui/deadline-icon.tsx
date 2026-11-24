import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from "../../shadcn-components/ui/tooltip";
import moment from 'moment';
import { Octagon, OctagonAlert } from 'lucide-react';
import { MoreTimeIcon } from '../../../assets/more-time-icon';
import { SubmissionPeriod } from '../../../model/submissionPeriod';


export const DeadlineIcon = ({ deadline, lateSubmission }: { deadline?: string; lateSubmission?: Array<SubmissionPeriod> }) => {


    const longestLateMs = Math.max(
        0,
        ...(lateSubmission ?? []).map((s: SubmissionPeriod) =>
        s.period ? moment.duration(s.period).asMilliseconds() : 0
        )
    );

    const deadlinePassed = moment().isAfter(moment(deadline).add(longestLateMs, "ms"));

    return (
        <div>
        {deadlinePassed && (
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
        {lateSubmission  && !deadlinePassed &&
            <MoreTimeIcon className="relative right-0 top-0 size-4 text-primary"/>
        }
        </div>
    );
}