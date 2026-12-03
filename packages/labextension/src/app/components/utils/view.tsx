import { matchPath } from "react-router";
import { Lecture } from "../../../model/lecture";
import { UserPermissions } from "../../../services/permission.service";
import { lectureQuery } from "../../../services/queries/lectures.queries";
import { queryClient } from "../../../widget";

export type Role = 'instructor' | 'student';

export const roleHome = (role: Role): string => `/${role}`;

export const isInstructor = (): boolean =>
  UserPermissions.hasElevatedPermissions();

export const canOpenAsInstructor = (lecture?: { role?: string } | null) =>
  lecture?.role === 'instructor' || lecture?.role === 'owner';

export const defaultRole = (): Role =>
  isInstructor() ? 'instructor' : 'student';

export const getActiveView = (pathname: string): Role =>
  pathname.startsWith('/student') ? 'student' : 'instructor';

export const switchViewPath = async (
  pathname: string,
  target: Role
): Promise<string> => {
  const source: Role = target === 'student' ? 'instructor' : 'student';
  const switched = pathname.replace(new RegExp(`^/${source}(?=/|$)`), `/${target}`);

  // student -> instructor inside a lecture: only allowed if instructor there
  if (target === 'instructor') {
    const lectureId = matchPath('/:view/lectures/:id/*', pathname)?.params.id;
    if (lectureId) {
      try {
        const lecture = await queryClient.query(lectureQuery(Number(lectureId)));
        if (!isInstructorInLecture(lecture)) return roleHome('instructor');
      } catch {
        return roleHome('instructor'); // lecture not accessible
      }
    }
  }

  return switched;
};

export const isInstructorInLecture = (lecture: Lecture) => {
  return UserPermissions.getScope(lecture) >= 1
};
