import React from "react";
import { Button } from "../../../../shadcn-components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "../../../../shadcn-components/ui/card";
import { CalendarX } from "lucide-react";
import { getDeadlineParts } from "../../../utils/deadline";
import { UpcomingAssignment } from "../../../../../services/assignments.service";
import { Link } from "react-router";
import { DeadlineIcon } from "../../../ui/deadline-icon";
import { StudentAssignmentBadge } from "../../../ui/student-assignment-badge";
import { useStudentAssignmentStatus } from "../../../../hooks/assignment/student-assignment-status-hook";


export const UpcomingAssignmentCard = ({ assignment }: { assignment: UpcomingAssignment } ) => {
  const deadline = getDeadlineParts(assignment.settings?.deadline);
  const status = useStudentAssignmentStatus(assignment.lecture.id, assignment);

  return (
  <Card className="w-full bg-card p-4 flex flex-row flex-wrap gap-4 items-center">
    <div className="flex relative flex-col bg-background p-1.5 items-center justify-center shrink-0">
      {deadline ? (
        <>
          <h6 className="text-[#1E1E1E] dark:text-[#F0F0F0] font-semibold text-[14px]">{deadline.date}</h6>
          <h6 className="text-secondary-background text-[12px]">{deadline.time}</h6>
          <DeadlineIcon
            assignment={assignment}
          />
        </>
      ) : (
        <CalendarX className="text-[#1E1E1E] dark:text-[#F0F0F0] size-6 my-2 mx-3" />
      )
    }
    </div>
    <div className="flex flex-1 grow basis-48 min-w-0 flex-col justify-around">
      <CardHeader className="flex flex-row min-w-0 items-center p-0">
        <CardTitle className="min-w-0 truncate text-[16px]">
          {assignment.name}
        </CardTitle>
        {(status === "new" || status === "changes") &&
          <StudentAssignmentBadge status={status} />
        }
      </CardHeader>
      <CardDescription className="text-[12px] text-[#1E1E1E] dark:text-[#F0F0F0] py-1">
        {assignment.lecture.name}
      </CardDescription>
    </div>
    <CardAction className="self-center">
      <Link to={`/student/lectures/${assignment.lecture.id}/assignments/${assignment.id}`} className="block w-full">
        <Button className={'w-full cursor-pointer'}>
            Go to assignment
        </Button>
      </Link>
    </CardAction>
  </Card>
  
  );
}


