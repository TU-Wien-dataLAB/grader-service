import React, { useEffect, useState } from "react";
import { ChangesAssignmentBadge, FeedbackAssignmentBadge, FetchedBadge, NewAssignmentBadge, NoSubmissionAssignmentBadge, SubmittedBadge } from "../../components/ui/badges";
import { Link } from 'react-router';
import { ArrowLeft, CircleMinus} from "lucide-react";
import { EmptyState } from "../../components/utils/empty-state";
import { EmptyIcon } from "../../../assets/empty-icon";
import { Button } from "../../shadcn-components/ui/button";
import { SubmissionStudent } from "../../components/grader-service/notebooks-and-files/submission-student";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { lectureQuery } from "../../../services/queries/lectures.queries";
import { lectureBasePath, openInFileBrowser } from '../../../services/local-file.service';
import { FileViewStudent } from "../../components/grader-service/notebooks-and-files/file-view-student";
import { getDateTime } from "../../components/utils/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../shadcn-components/ui/tooltip";
import { RestoreDropdownStudent } from "../../components/grader-service/notebooks-and-files/restore-dropdown-student";
import { ModaleDialog } from "../../components/grader-service/notebooks-and-files/modale-dialog-student";
import { useMutationStatus } from "../../../widget";
import { SuccessBanner } from "../../components/ui/success-banner";
import { ErrorBanner } from "../../components/ui/error-banner";
import { useAssignmentPull } from "../../hooks/assignment/assignment-pull-hook";
import { useAssignmentReset } from "../../hooks/assignment/assignment-reset-hook";
import { useAssignmentSubmit } from "../../hooks/submissions/submission-submit-hook";
import { Spinner } from "../../shadcn-components/ui/spinner";
import { getHasDeadlinePassed, getIsInLateSubmissionPeriod } from "../../components/utils/deadline";
import { useAssignmentDownload } from "../../hooks/submissions/submission-download-hook";
import { InformationBanner } from "../../components/ui/information-banner";
import { SubmissionPeriod } from "../../../model/submissionPeriod";
import moment from "moment";
import { DeadlineIcon } from "../../components/ui/deadline-icon";
import { assignmentQuery } from "../../../services/queries/assignments.queries";
import { assignmentFilesQuery } from "../../../services/queries/files.queries";
import { submissionsCountQuery, submissionsQuery } from "../../../services/queries/submissions.queries";


export const Assignment = () => {
    const params = useParams();
    const lectureId = Number(params.lectureId);
    const assignmentId = Number(params.assignmentId);

    const { data: lecture } = useQuery(lectureQuery(lectureId));
    const { data: assignment, isPending: isAssignmentPending, isError: isAssignmentError } = useQuery(assignmentQuery(lectureId, assignmentId));
    const { data: submissionCount = 0 } = useQuery(submissionsCountQuery(lectureId, assignmentId));
    const { data: files, isPending: isFilesPending } = useQuery(assignmentFilesQuery(lectureId, assignmentId, lecture?.code));
    const { data: submissions } = useQuery(submissionsQuery(lectureId, assignmentId));

    const maxSubmissions = assignment?.settings?.max_submissions;
    const deadline = assignment?.settings?.deadline;
    const isSubmitted = submissionCount > 0;
    const isAssignmentfetched = (files?.length ?? 0) > 0;
    const feedbackStatus = submissions?.some(s => s.feedback_status === 'generated') ?? false;
    const maxSubmissionsReached = submissionCount >= (maxSubmissions ?? Infinity); 
    const newChanges = false;
    
    const hasDeadlinePassed = getHasDeadlinePassed(assignment);
    const isInLateSubmission = getIsInLateSubmissionPeriod(assignment);
    
    const latePeriods = deadline
        ? (assignment?.settings?.late_submission ?? [])
            .filter((s: SubmissionPeriod) => s.period)
            .map((s: SubmissionPeriod) => ({
                until: moment(deadline).add(moment.duration(s.period)),
                deduction: Math.round((1 - (s.scaling ?? 1)) * 100),
            }))
            .sort((a, b) => a.until.valueOf() - b.until.valueOf())
        : [];

    const { status } = useMutationStatus();   
    const { handlePullAssignment, isPulling } = useAssignmentPull();
    const { handleResetAssignment } = useAssignmentReset();
    const { handleSubmitAssignment } = useAssignmentSubmit();
    const { handleDownload } = useAssignmentDownload();

    const [openReset, setOpenReset] = useState(false);
    const [openSubmit, setOpenSubmit] = useState(false);

    useEffect(() => {
        if (!lecture?.code) return;
        openInFileBrowser(`${lectureBasePath}${lecture.code}/assignments/${assignmentId}`);
    }, [lecture?.code, assignmentId]);

    const badgeCase = () => {
        if (!isFilesPending && !isAssignmentfetched && !isAssignmentPending) {
            return <NewAssignmentBadge/>;
        }else if (feedbackStatus) {
            return <FeedbackAssignmentBadge/>;
        }else if(submissions?.length === 0 && hasDeadlinePassed){
            return <NoSubmissionAssignmentBadge/>
        }else if(newChanges){
            return <ChangesAssignmentBadge/>
        }else if(isSubmitted){
            return <SubmittedBadge/>;
        }else{
            return <FetchedBadge/>;
        }
    }

    return(
        <>
        <div
        className={
            'flex flex-col bg-background items-start p-6 gap-6 self-stretch w-full h-full overflow-hidden'
            }
        >   
            {!isAssignmentPending && !isAssignmentError ? (
            <>
            <div className={'flex flex-row gap-4 items-center w-full'}>
                <Link to={`/student/lectures/${lectureId}`} >
                    <ArrowLeft className={'size-4 cursor-pointer text-primary'} />
                </Link>
              <h1 className={'text-2xl w-full font-bold truncate'}>
                {assignment?.name}
              </h1>
            </div>

            {(!isSubmitted && hasDeadlinePassed) && <ErrorBanner title="Assignment unavailable" message="The deadline has passed, and this assignment can no longer be accessed." />}
            {newChanges && <InformationBanner title="Assignment updated" message="Your instructor made changes to this assignment. Please load the latest version to continue."/>}
            {isInLateSubmission && !maxSubmissionsReached && (
                <InformationBanner
                    title="Late submission available"
                    message={
                    <>
                        <p>The deadline has passed. You can still submit late, with these deductions:</p>
                        <ul className="mt-1 list-disc pl-5">
                        {latePeriods
                            .filter((p) => p.until.isAfter(moment()))
                            .map((p) => (
                            <li key={p.until.toISOString()}>
                                until {p.until.format('DD.MM.YYYY HH:mm')}: {p.deduction}% of the points will be deducted
                            </li>
                            ))}
                        </ul>
                    </>
                    }
                />
            )}
            {status.status === 'success' && <SuccessBanner message={status.message} />}
            {status.status === 'error' && <ErrorBanner message={status.message} />}


            <div className="grid grid-cols-[auto_1fr] grid-rows-3 text-[14px] gap-x-4 gap-y-1 items-center">
                <h6 className="font-bold">Status</h6>
                {badgeCase()}
                <h6 className="font-bold">Deadline</h6>
                <div className="flex flex-row gap-2 items-center">
                    <h6>
                        {assignment.settings?.deadline
                        ? getDateTime(new Date(assignment.settings?.deadline))
                        : '-'}
                    </h6>
                    <DeadlineIcon 
                        assignment={assignment}
                    />
                </div>

                <h6 className="font-bold">Max Points</h6>
                <h6>{assignment?.points}</h6>
            </div>        

            <div className={'w-full flex flex-col gap-6 overflow-y-auto'}>
                <div className={'flex flex-col gap-4 w-full'}>
                    <div className={'flex flex-row w-full'}>
                        <h2 className={'text-[20px] w-full font-bold truncate'}>
                            Notebook & files
                        </h2>
                        {isAssignmentfetched && (
                        <div className={'flex flex-row items-center gap-2 ml-auto'}>
                            <Button 
                                variant="outline"
                                onClick={e => {
                                    e.stopPropagation(); 
                                    setOpenReset(true);
                                }}
                            >
                                Reset
                            </Button>
                            {isSubmitted && (submissions?.length > 0) && (
                                <RestoreDropdownStudent
                                    submissions={submissions}
                                    lectureId={lectureId}
                                    assignmentId={assignmentId}
                                />                 
                            )}
                            
                        </div>
                        )}
                    </div>               

                    {isAssignmentfetched ? (
                        <div className="flex flex-col self-stretch overflow-y-auto gap-4">
                            <div className="flex flex-col gap-2">
                                <FileViewStudent entries={files ?? []} onDownload={handleDownload} />
                            </div>
                            <div className="flex flex-row gap-4">
                                <Tooltip>
                                    <TooltipTrigger>
                                            <Button
                                                variant="default"
                                                disabled={hasDeadlinePassed || maxSubmissionsReached}
                                                onClick={e => {
                                                    if (newChanges){
                                                        handlePullAssignment(lectureId, assignmentId)
                                                    }else {
                                                        e.stopPropagation(); 
                                                        setOpenSubmit(true);
                                                    }
                                                    
                                                }}
                                            >
                                                {hasDeadlinePassed ? (
                                                    <>
                                                        <CircleMinus className="fill-primary-foreground stroke-border" />
                                                        Submit
                                                    </>
                                                ) : maxSubmissionsReached ? (
                                                    <>
                                                        <CircleMinus className="fill-primary-foreground stroke-border" />
                                                        Submit (0 left)
                                                    </>
                                                ) : newChanges ? (
                                                    <>
                                                        Fetch changes
                                                    </>
                                                ) : (
                                                    <>
                                                        Submit{' '}
                                                        {maxSubmissions
                                                            ? `(${maxSubmissions - submissionCount} left)`
                                                            : null}
                                                    </>
                                                )}
                                            </Button>
                                    </TooltipTrigger>
                                    {!hasDeadlinePassed && maxSubmissionsReached && (
                                        <TooltipContent className="max-w-50">
                                            You've reached the maximum number of submissions.
                                        </TooltipContent>
                                    )}
                                    {hasDeadlinePassed && (
                                        <TooltipContent className="max-w-50">
                                            The deadline has passed. You can no longer submit.
                                        </TooltipContent>
                                    )}
                                </Tooltip>
                                <Button
                                    variant="outline"
                                    onClick={() =>
                                        openInFileBrowser(
                                            `${lectureBasePath}${lecture.code}/assignments/${assignmentId}`
                                        )
                                    }
                                >
                                    Show in filebrowser
                                </Button>
                            </div>
                        </div>
                    ) : !isPulling ? (
                        <div className="flex flex-col items-center py-2 self-stretch w-full">
                            <div className="max-w-xs text-center">
                                <EmptyState
                                    title="No notebooks & files yet"
                                    icon={<EmptyIcon />}
                                    description='Use "Fetch notebooks & files" to load content or "Show in filebrowser" to access them manually.'
                                />
                            </div>
                            {!hasDeadlinePassed && <div className="flex flex-row gap-4">
                                <Button
                                    variant="default"
                                    onClick={() => {
                                        handlePullAssignment(lectureId, assignmentId);
                                        openInFileBrowser(`${lectureBasePath}${lecture.code}/assignments/${assignmentId}`);
                                        }
                                    }
                                >
                                    Fetch notebooks & files
                                </Button>
                            </div>
}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center py-6 self-stretch w-full">
                            <Spinner className="size-24 text-primary"/>
                            <div className="text-[24px] font-bold text-secondary-background pl-3">
                                Loading...
                            </div>
                        </div>
                    )}
                </div>      
            
                {submissions && isSubmitted && (
                <div className={'w-full'}>
                    <h2 className={'text-[20px] w-full font-bold truncate'}>
                        Submissions ({submissionCount}{maxSubmissions != null && `/${maxSubmissions}`})
                    </h2>
                        <SubmissionStudent 
                            submissions={submissions}
                            lectureId={lectureId}
                            assignmentId={assignmentId}
                        />
                </div>
                )}
            </div>
            </>
            ) : (

            <div className={'flex flex-row gap-4 items-center w-full'}>
                <Link to={`/student/lectures/${lectureId}`} >
                    <ArrowLeft className={'size-4 cursor-pointer text-primary'} />
                </Link>
                {isAssignmentPending && (
                    <div className="flex flex-col items-center py-6 self-stretch w-full">
                        <Spinner className="size-24 text-primary"/>
                        <div className="text-[24px] font-bold text-secondary-background pl-3">
                            Loading...
                        </div>
                    </div>
                )}
                {isAssignmentError && (
                    <div className="flex flex-col items-center py-6 self-stretch w-full">
                        <div className="text-[24px] font-bold text-secondary-background pl-3">
                            Error opening the assignment.
                        </div>
                    </div>
                )}
                
            </div>    
            )}

        </div>
        {openReset && (
        <ModaleDialog
            title="Reset"
            description="Are you sure you want to reset this assignment? This action cannot be undone and all progress will be permanently deleted."
            actionDescription= "Reset assignment"
            doAction= {() => handleResetAssignment(lectureId, assignmentId)}
            openDialog= {openReset}
            setOpenDialog= {open => { if (!open) setOpenReset(false); }}
        />
        )}
        {openSubmit && (
        <ModaleDialog
            title="Submit assignment"
            description="You are submitting an assignment. It will count towards your number of submissions."
            actionDescription= "Submit"
            doAction= {() => handleSubmitAssignment(lectureId, assignmentId)}
            openDialog= {openSubmit}
            setOpenDialog= {open => { if (!open) setOpenSubmit(false); }}
        />
        )}
        </>
    );


}