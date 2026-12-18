import { createRoutesFromElements, redirect, Route } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { Root } from './app/root';
import { Dashboard } from './app/pages/instructor-view/dashboard';
import { Dashboard as StudentDashboard } from './app/pages/student-view/dashboard';
import React from 'react';
import { Lecture } from './app/pages/instructor-view/lecture';
import { Lecture as StudentLecture } from './app/pages/student-view/lecture';
import {
  lectureQuery,
} from './services/queries/lectures.queries';
import { queryClient } from './widget';
import { getCurrentUserQuery } from './services/queries/users.queries';
import { assignmentQuery, assignmentsQuery } from './services/queries/assignments.queries';
import { UserPermissions } from './services/permission.service';
import { Assignment as StudentAssignment} from './app/pages/student-view/assignment';
import { Assignment } from './app/pages/instructor-view/assignment';
import EditSubmission from './app/components/grader-service/submissions/edit-submission';

type Role = 'instructor' | 'student';

const getRole = (): Role =>
  UserPermissions.hasElevatedPermissions() ? 'instructor' : 'student';

const roleHome = (role: Role) => `/${role}`;

// Redirects if the user is in the wrong view.
const requireRole = (role: Role) => {
  const actual = getRole();
  if (actual !== role) throw redirect(roleHome(actual));
};

const lectureLoader = async ({ params }: LoaderFunctionArgs): Promise<null> => {
  const lectureId = Number(params.lectureId);
  await Promise.all([
    queryClient.ensureQueryData(lectureQuery(lectureId)),
    queryClient.ensureQueryData(assignmentsQuery(lectureId))
  ]);
  return null;
};

const roleRoutes = (
  role: Role,
  dashboard: React.ReactNode,
  lecture: React.ReactNode,
  assignment: React.ReactNode,
  extraRoutes?: React.ReactNode
) => (
  <Route
    path={role}
    loader={async () => {
      requireRole(role);
      await queryClient.ensureQueryData(getCurrentUserQuery());
      return null;
    }}
  >
    <Route index element={dashboard} />
    <Route
      path="lectures/:lectureId"
      element={lecture}
      loader={lectureLoader}
    />
    <Route
      path="lectures/:lectureId/assignments/:assignmentId"
      element={assignment}
      loader={lectureLoader}
    />
    {extraRoutes}
  </Route>
);

export const getRoutes = () => {

  return createRoutesFromElements(
    <Route
      path={'/'}
      element={<Root />}
      loader={async () => {
        await queryClient.query(getCurrentUserQuery());
        return null;
      }}
    >
      <Route index loader={() => redirect(roleHome(getRole()))} />

      {roleRoutes(
        'instructor', 
        <Dashboard />, 
        <Lecture />, 
        <Assignment />,
        <Route
        path={'lectures/:lid/assignments/:aid/submissions/:sid/edit'}
        element={<EditSubmission />}
        loader={async ({ params }) => {
          await queryClient.query(
            assignmentQuery(Number(params.lid), Number(params.aid))
          );
          return null;
        }}
      />
        )}

      {roleRoutes(
        'student',
        <StudentDashboard />,
        <StudentLecture />,
        <StudentAssignment />
      )}

    </Route>
  );
};


