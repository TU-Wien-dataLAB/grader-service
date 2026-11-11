import React from "react";
import { FeedbackAssignmentBadge, FetchedBadge, NewAssignmentBadge, SubmittedBadge } from "../../components/ui/badges";
import { Link } from 'react-router';
import { ArrowLeft, EllipsisVertical} from "lucide-react";
import { EmptyState } from "../../components/utils/empty-state";
import { EmptyIcon } from "../../../assets/empty-icon";
import { Button } from "../../shadcn-components/ui/button";
import { FileStudent } from "../../components/grader-service/notebooks/file-student";
import { FolderStudent } from "../../components/grader-service/notebooks/folder-student";
import { SubmissionStudent } from "../../components/grader-service/notebooks/submission-student";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
//import { lectureQuery } from "../../../services/queries/lectures.queries";
//import { getFiles, lectureBasePath } from '../../../services/local-file.service';
import { getSubmissions } from "../../../services/submissions.service";
import { getAssignment } from "../../../services/assignments.service";
import { IFile } from "../../../services/local-file.service";
import { Submission } from "../../../model/submission";

//TODO: delete mockFiles when files are available from backend
const mockFiles: IFile[] = [
  {
    name: 'notebook.ipynb',
    path: 'notebook.ipynb',
    type: 'file',
    last_modified: '2026-11-05T09:12:00Z',
    size: 31_457_280, // ~30 MB
    content: [],
  },
  {
    name: 'data',
    path: 'data',
    type: 'directory',
    last_modified: '2026-11-06T14:45:00Z',
    size: 0,
    content: [
      {
        name: 'train.csv',
        path: 'data/train.csv',
        type: 'file',
        last_modified: '2026-11-06T14:40:00Z',
        size: 2_411_724, // ~2.3 MB
        content: [],
      },
      {
        name: 'test.csv',
        path: 'data/test.csv',
        type: 'file',
        last_modified: '2026-11-06T14:41:00Z',
        size: 604_160, // ~590 KB
        content: [],
      },
      {
        name: 'raw',
        path: 'data/raw',
        type: 'directory',
        last_modified: '2026-11-06T14:42:00Z',
        size: 0,
        content: [
          {
            name: 'dump.json',
            path: 'data/raw/dump.json',
            type: 'file',
            last_modified: '2026-11-06T14:42:00Z',
            size: 1_024, // 1 KB
            content: [],
          },
        ],
      },
    ],
  },
  {
    name: 'script.py',
    path: 'script.py',
    type: 'file',
    last_modified: '2026-11-07T18:30:00Z',
    size: 4_096, // 4 KB
    content: [],
  },
];

const mockSubmissions = [
  {
    id: 1,
    submitted_at: '2026-11-03T09:12:00Z',
    auto_status: 'automatically_graded',
    manual_status: 'not_graded',
    user_id: 7,
    user_display_name: 'Lina Hoffmann',
    grading_score: 6,
    score_scaling: 1,
    score: 6,
    assignid: 33,
    commit_hash: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0',
    feedback_status: 'not_generated',
    edited: false,
  },
  {
    id: 2,
    submitted_at: '2026-11-06T14:45:00Z',
    auto_status: 'automatically_graded',
    manual_status: 'manually_graded',
    user_id: 7,
    user_display_name: 'Lina Hoffmann',
    grading_score: 8,
    score_scaling: 1,
    score: 8,
    assignid: 33,
    commit_hash: 'b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1',
    feedback_status: 'not_generated',
    edited: true,
  },
] as Submission[];

export const Assignment = () => {
    const params = useParams();
    const lectureId = Number(params.lectureId);

    /*const { data: lecture } = useQuery(
        lectureQuery(lectureId)
    );*/
    const assignmentId = Number(params.assignmentId);

    const { data: assignment, isPending: isAssignmentPending } = useQuery({
    queryKey: ['assignment', lectureId, assignmentId],
    queryFn: async () => {
        const assignment = await getAssignment(lectureId, assignmentId);
        return assignment;
    },
    }); 
    const maxSubmissions = assignment?.settings?.max_submissions;

    const { data: files } = useQuery({
    queryKey: ['files', lectureId, assignmentId],
    queryFn: async () => {
        //TODO: uncomment when files are available
        //const files = await getFiles(`${lectureBasePath}${lecture?.code}/assignments/${assignmentId}`); 
        const files = mockFiles;
        return files
    },
    }); 
    const isAssignmentfetched = files?.length > 0;

    const { data: submissions } = useQuery({
    queryKey: ['submissions', lectureId, assignmentId],
    queryFn: async () => {
        //TODO: uncomment when files are available
        //const submissions = await getSubmissions(lectureId, assignmentId, undefined, false);
        const submissions = mockSubmissions;
        return submissions;
    },
    }); 
    const isSubmitted = submissions?.length > 0;

    const { data: feedbackStatus } = useQuery({
    queryKey: ['feedbackStatus', lectureId, assignmentId],
    queryFn: async () => {
        const submissions = await getSubmissions(lectureId, assignmentId, undefined, false);
        for (const s of submissions){
            if(s.feedback_status) return true;
        }
        return false;
    },
    }); 

    const badgeCase = () => {
        if (!isAssignmentfetched) {
            return <NewAssignmentBadge/>;
        }else if (feedbackStatus) {
            return <FeedbackAssignmentBadge/>;
        }else if(isSubmitted){
            return <SubmittedBadge/>;
        }else{
            return <FetchedBadge/>;
        }
    }

    const FileTree = ({ entries, nested = false }: { entries: IFile[]; nested?: boolean }) => {
        const files = entries.filter(e => e.type !== 'directory');
        const folders = entries.filter(e => e.type === 'directory');

        return (
            <>
            {files.map(file => (
                <FileStudent key={file.path} name={file.name} nested={nested} />
            ))}
            {folders.map(folder => (
                <FolderStudent key={folder.path} name={folder.name}>
                <FileTree entries={folder.content ?? []} nested />
                </FolderStudent>
            ))}
            </>
        );
    };

    return(
        <div
        className={
            'flex flex-col bg-background items-start p-6 gap-6 self-stretch w-full h-full overflow-hidden'
            }
        >   
            {!isAssignmentPending && (
            <>
            <div className={'flex flex-row gap-4 items-center w-full'}>
                <Link to={`/student/lectures/${lectureId}`} >
                <Button variant="link">
                    <ArrowLeft className="h-6 w-6 text-primary" />
                </Button>
                </Link>
              <h1 className={'text-2xl w-full font-bold truncate'}>
                {assignment?.name}
              </h1>
            </div>

            <div className="grid grid-cols-[auto_1fr] grid-rows-3 text-[14px] gap-x-4 gap-y-1 items-center">
                <h6 className="font-bold">Status</h6>

                {badgeCase()}

                <h6 className="font-bold">Deadline</h6>
                <h6>{assignment?.settings?.deadline}</h6>

                <h6 className="font-bold">Max Points</h6>
                <h6>{assignment?.points}</h6>
            </div>
            </>
            )}

            <div className={'w-full flex flex-col gap-6 overflow-y-auto'}>
                <div className={'flex flex-col gap-4 w-full'}>
                    <div className={'flex flex-row w-full'}>
                        <h2 className={'text-[20px] w-full font-bold truncate'}>
                            Notebook & files
                        </h2>
                        {isAssignmentfetched && (
                        <div className={'flex flex-row items-center gap-2 ml-auto'}>
                            <Button variant="outline">Reset</Button>
                            <EllipsisVertical className="h-6 w-6 m-2 text-primary" />
                        </div>
                        )}
                    </div>
                

                {isAssignmentfetched ? (
                    <div className="flex flex-col self-stretch overflow-y-auto gap-4">
                        <div className={'flex flex-col gap-2'}>
                            <FileTree entries={files ?? []} />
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
            
            {isAssignmentfetched && isSubmitted && (
            <div className={'w-full'}>
                <h2 className={'text-[20px] w-full font-bold truncate'}>
                    Submissions ({submissions.length}{maxSubmissions != null && `/${maxSubmissions}`})
                </h2>

                  <SubmissionStudent submissions={mockSubmissions}/>
         
            </div>
            )}
            </div>

        </div>
    );


}