import React from "react";
import { FeedbackAssignmentBadge, FetchedBadge, NewAssignmentBadge, SubmittedBadge } from "../../components/ui/badges";
import { ArrowLeft, EllipsisVertical } from "lucide-react";
import { EmptyState } from "../../components/utils/empty-state";
import { EmptyIcon } from "../../../assets/empty-icon";
import { Button } from "../../shadcn-components/ui/button";
import { FileStudent } from "../../components/grader-service/notebooks/file-student";
import { FolderStudent } from "../../components/grader-service/notebooks/folder-student";

type AssignmentStatus = 'new' | 'fetched' | 'submitted' | 'feedback';

const STATUS_BADGES: Record<AssignmentStatus, React.ReactNode> = {
  new: <NewAssignmentBadge />,
  fetched: <FetchedBadge />,
  submitted: <SubmittedBadge />,
  feedback: <FeedbackAssignmentBadge />,
};

export const Assignment = () => {
    const status: AssignmentStatus = 'fetched';
    const files = ["file1.ipynb", "file2.py"]; 

    return(
        <div
        className={
            'flex flex-col bg-background items-start p-6 gap-6 self-stretch w-full h-full overflow-hidden'
            }
        >
            <div className={'flex flex-row gap-4 items-center w-full'}>
                <ArrowLeft className="h-6 w-6 m-2 text-primary" />
              <h1 className={'text-2xl w-full font-bold truncate'}>
                Assignment 1: Logic Basic
              </h1>
            </div>

            <div className="grid grid-cols-[auto_1fr] grid-rows-3 text-[14px] gap-x-4 gap-y-1 items-center">
                <h6 className="font-bold">Status</h6>

                {STATUS_BADGES[status]}

                <h6 className="font-bold">Deadline</h6>
                <h6>10.10.2026 12:00:00</h6>

                <h6 className="font-bold">Max Points</h6>
                <h6>800</h6>
            </div>

            <div className={'w-full flex flex-col gap-6'}>
                <div className={'flex flex-col gap-4 w-full'}>
                    <div className={'flex flex-row w-full'}>
                        <h2 className={'text-[20px] w-full font-bold truncate'}>
                            Notebook & files
                        </h2>
                        <div className={'flex flex-row items-center gap-2 ml-auto'}>
                            <Button variant="outline">Reset</Button>
                            <EllipsisVertical className="h-6 w-6 m-2 text-primary" />
                        </div>
                    </div>
                

                {files.length > 0 ? (
                    <div className="flex flex-col self-stretch overflow-y-auto gap-4">
                        <div className={'flex flex-col gap-2'}>
                            <FileStudent />
                            <FileStudent />
                            <FolderStudent />
                        </div>
                        <div className={'flex flex-row gap-4'}>
                            <Button variant="default">
                                Submit
                            </Button>
                            <Button variant="outline">
                                Show in filebrowser
                            </Button>
                        </div>
                    </div>
                    
        
                ) : (
                    <div className={'flex flex-col items-center py-6 self-stretch w-full'}>
                        <div className={'max-w-xs text-center'}>
                            <EmptyState
                                title={'No notebooks & files yet'}
                                icon={<EmptyIcon />}
                                description={
                                'Use "Fetch notebooks & files" to load content or "Show in filebrowser" to access them manually.'
                                }
                            />
                        </div>
                        <div className={'flex flex-row gap-4'}>
                            <Button variant="default">
                                Fetch notebooks & files
                            </Button>
                            <Button variant="outline">
                                Show in filebrowser
                            </Button>
                        </div>
                    </div>
                )}
            </div>      

            <div className={'w-full'}>
                <h2 className={'text-[20px] w-full font-bold truncate'}>
                    Submissions (2/3)
                </h2>

                {/* Submission content will be displayed here */}
         
            </div>
            </div>

        </div>
    );


}