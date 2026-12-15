import { getLectures, getLecture, getLectureUsers } from '../lectures.service';
import { queryOptions } from '@tanstack/react-query';
import { useLectureFilters } from '../../app/stores/lecture-filter-store';
import { useShallow } from 'zustand/react/shallow';

export const lecturesQuery = (instructor: boolean = false) => {
  const { filterBy, sortBy, page, perPage, searchQuery } = useLectureFilters(
    useShallow(s => ({
      filterBy: s.filterBy,
      sortBy: s.sortBy,
      page: s.page,
      perPage: s.perPage,
      searchQuery: s.searchQuery
    }))
  );
  const key = sortBy.key;
  const dir = sortBy.dir;
  return queryOptions({
    queryKey: [
      'lectures',
      { instructor, filterBy, key, dir, page, perPage, searchQuery }
    ],
    queryFn: () =>
      getLectures(
        {
          complete: filterBy === 'all' ? null : filterBy === 'completed',
          sort_by: key,
          order: dir,
          search: searchQuery
        },
        instructor,
        page,
        perPage
      )
  });
};

/**
 * Query for the global navigation surfaces (sidebar, JupyterLab menu).
 * Fetches the full, unpaginated lecture list for the given scope — always the
 * complete accessible set, ordered by name. It is independent of the
 * dashboard's filter, search, sort and pagination state, and the backend
 * deliberately ignores those params when pagination is disabled.
 */
export const allLecturesQuery = (instructor: boolean = false) =>
  queryOptions({
    queryKey: ['lectures', 'all', instructor],
    queryFn: () => getLectures({}, instructor, 1, 20, false, false)
  });

export const lectureQuery = (lectureId: number) =>
  queryOptions({
    queryKey: ['lectures', lectureId],
    queryFn: async () => getLecture(lectureId, false)
  });

export const lectureUsersQuery = (lectureId: number) =>
  queryOptions({
    queryKey: ['lectureUsers', lectureId],
    queryFn: async () => getLectureUsers(lectureId, false)
  });
