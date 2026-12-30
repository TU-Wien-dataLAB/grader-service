import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router';
import { lectureQuery } from '../../../services/queries/lectures.queries';
import { ArrowLeft } from 'lucide-react';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../shadcn-components/ui/tabs';
import { FilesView } from '../../components/grader-service/notebooks-and-files/files-view';
import {
  assignmentStatus,
  gradingType
} from '../../components/utils/assignment-metadata';
import { assignmentQuery } from '../../../services/queries/assignments.queries';
import {
  lectureBasePath,
  makeDirs,
  openInFileBrowser
} from '../../../services/local-file.service';
import Submissions from '../../components/grader-service/submissions/submissions';
import { selectedDirQuery } from '../../../services/queries/files.queries';
import { StatisticsView } from '../../components/grader-service/statistics/statistics-view';

export const Assignment = () => {
  const params = useParams();

  const lectureId = Number(params.lid);
  const assignmentId = Number(params.aid);

  const { data: selectedDir } = useQuery(
    selectedDirQuery(lectureId, assignmentId)
  );
  const { data: lecture } = useQuery(lectureQuery(lectureId));
  const { data: assignment } = useQuery(
    assignmentQuery(lectureId, assignmentId)
  );

  const location = useLocation();
  const { activeTab } = (location.state as { activeTab?: string }) ?? {};

  const [currentTab, setCurrentTab] = useState(
    activeTab ?? 'notebooks-and-files'
  );

  useEffect(() => {
    if (activeTab === 'submissions') {
      if (!lecture?.code) {
        return;
      }
      const directoryNames = [
        lecture.code,
        'manualgrade',
        String(assignmentId)
      ];
      const path = `${lectureBasePath}${lecture?.code}/manualgrade/${assignmentId}`;
      const openDirectory = async () => {
        await makeDirs(lectureBasePath, directoryNames);
        openInFileBrowser(path);
      };
      openDirectory();
      openInFileBrowser(
        `${lectureBasePath}${lecture?.code}/manualgrade/${assignmentId}`
      );
    } else {
      openInFileBrowser(
        `${lectureBasePath}${lecture?.code}/${selectedDir}/${assignmentId}`
      );
    }
  }, [assignmentId, lecture?.code, selectedDir, activeTab]);

  return (
    <div
      className={
        'flex p-6 flex-col items-start gap-6 w-full h-full bg-background'
      }
    >
      <div className={'flex items-center gap-6 self-stretch'}>
        <div className={'flex items-center gap-4 w-full'}>
          <Link to={`/lectures/${lectureId}`}>
            <ArrowLeft className={'size-4 cursor-pointer text-primary'} />
          </Link>
          <div
            className={'flex flex-col justify-center items-start gap-1 w-full'}
          >
            <h1 className={'text-2xl font-bold truncate w-full'}>
              {assignment?.name}
            </h1>
            <div className={'flex items-center gap-4'}>
              {assignmentStatus(assignment?.status)}
              {gradingType(
                assignment?.settings.autograde_type,
                assignment?.status === 'complete'
              )}
            </div>
          </div>
        </div>
      </div>
      <Tabs
        value={currentTab}
        onValueChange={setCurrentTab}
        className={'flex-col w-full gap-6 min-h-0'}
      >
        <TabsList variant="line" className={'border-b-border border-b w-full'}>
          <TabsTrigger value="notebooks-and-files">
            Notebooks & files
          </TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
          <TabsTrigger value="statistics">Statistics</TabsTrigger>
        </TabsList>
        <TabsContent value="notebooks-and-files" className={'min-h-0'}>
          <FilesView lectureId={lectureId} assignmentId={assignmentId} />
        </TabsContent>
        <TabsContent value="statistics">
          <StatisticsView lectureId={lectureId} assignmentId={assignmentId} />
        </TabsContent>
        <TabsContent value="submissions">
          <Submissions lectureId={lectureId} assignmentId={assignmentId} />
        </TabsContent>
      </Tabs>
    </div>
  );
};
