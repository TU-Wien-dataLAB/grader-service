import { createRoutesFromElements, redirect, Route } from 'react-router';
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
import { assignmentsQuery } from './services/queries/assignments.queries';
import { Assignment } from './app/pages/instructor-view/assignment';
import { Assignment as StudentAssignment } from './app/pages/student-view/assignment';
import { selectedDirQuery } from './services/queries/files.queries';
import { defaultRole, isInstructor, Role, roleHome } from './app/components/utils/view';

const requireRole = (role: Role) => {
  if (role === 'instructor' && !isInstructor()) throw redirect('/student');
};

export const getRoutes = () => {

  return createRoutesFromElements(
    <Route
      element={<Root />}
      path={'/'}
      loader={async () => {
        await queryClient.query(getCurrentUserQuery());
        return null;
      }}
    >
      <Route index loader={() => redirect(roleHome(defaultRole()))} />
      <Route
        index
        element={<Dashboard />}
        path={'instructor'}
        loader={async () => {
          requireRole('instructor');
          await queryClient.query(getCurrentUserQuery());
          return null;
        }}
      ></Route>
      <Route
        path={'instructor/lectures/:id'}
        element={<Lecture />}
        loader={async ({ params }) => {
          requireRole('instructor');
          await queryClient.query(
            assignmentsQuery(Number(params.id))
          );
          return null;
        }}
      ></Route>
      <Route
        path={'instructor/lectures/:lid/assignments/:aid'}
        element={<Assignment />}
        loader={async ({ params }) => {
          requireRole('instructor');
          await Promise.all([
            queryClient.query(
              selectedDirQuery(Number(params.lid), Number(params.aid))
            ),
          ]);
          return null;
        }}
      />

      <Route
        index
        element={<StudentDashboard />}
        path={'student'}
        loader={async () => {
          requireRole('student');
          await queryClient.query(getCurrentUserQuery());
          return null;
        }}
      ></Route>
      <Route
        path={'student/lectures/:id'}
        element={<StudentLecture />}
        loader={async ({ params }) => {
          requireRole('student');
          await queryClient.query(lectureQuery(Number(params.id)));
          await queryClient.query(assignmentsQuery(Number(params.id)));
          return null;
        }}
      ></Route>
      <Route
        path={'student/lectures/:lectureId/assignments/:assignmentId'}
        element={<StudentAssignment />}
        loader={async ({ params }) => {
          requireRole('student');
          const lectureId = Number(params.lectureId);
          await queryClient.query(lectureQuery(lectureId));
          return null;
        }}
      ></Route>
    </Route>
  );
};


