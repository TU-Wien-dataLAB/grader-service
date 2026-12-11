import { Badge } from '../../shadcn-components/ui/badge';
import React from 'react';

const commonStyle = 'text-foreground';

export const FullyAutomaticGradingBadge = ({
  className = ''
}: {
  className?: string;
}) => {
  return (
    <Badge
      className={`${className}${commonStyle} bg-[#DAAFFA] border-[#9C7DB2] dark:bg-[#3E0668] dark:border-[#9C7DB2]`}
    >
      Fully automatic grading
    </Badge>
  );
};

export const AutomaticGradingBadge = ({
  className = ''
}: {
  className?: string;
}) => {
  return (
    <Badge
      className={`${className} ${commonStyle} bg-[#FFC89E] border-[#FF9D52] dark:bg-[#7A3500] dark:border-[#FFAB6B]`}
    >
      Automatic grading
    </Badge>
  );
};

export const ManualGradingBadge = ({
  className = ''
}: {
  className?: string;
}) => {
  return (
    <Badge
      className={`${className} ${commonStyle} bg-[#AEDCE5] border-[#8CB0B8] dark:bg-[#395F66] dark:border-[#587C85]`}
    >
      Manual grading
    </Badge>
  );
};

export const CreatedAssignmentBadge = ({
  className = ''
}: {
  className?: string;
}) => {
  return (
    <Badge
      className={`${className} ${commonStyle} bg-[#FF9090] border-[#CC7373] dark:bg-[#C72828] dark:border-[#EB4242]`}
    >
      Not released
    </Badge>
  );
};

export const ReleasedAssignmentBadge = ({
  className = ''
}: {
  className?: string;
}) => {
  return (
    <Badge
      className={`${className} ${commonStyle} bg-[#CED662] border-[#ACB252] dark:bg-[#66611A] dark:border-[#D8D59C]`}
    >
      Released
    </Badge>
  );
};

export const CompletedAssignmentBadge = ({
  className = ''
}: {
  className?: string;
}) => {
  return (
    <Badge
      className={`${className} ${commonStyle} bg-primary border-primary-hover opacity-80`}
    >
      Completed
    </Badge>
  );
};

export const ChangesAssignmentBadge = ({ 
  className = ''
 }: { 
  className?: string; 
 }) => {
  return(<Badge
      className={`${className} ${commonStyle} bg-[#FFEB99] border-[#F5C918]`}
    >
      Changes
    </Badge> 
    );
 };

 export const NewAssignmentBadge = ({ 
  className = ''
 }: { 
  className?: string; 
 }) => {
  return(<Badge
      className={`${className} ${commonStyle} bg-[#FF9EE5] border-[#CC7EB7] dark:bg-[#7A005A] dark:border-[#D391C2]`}
    >
      New
    </Badge> 
    );
 };

 export const NoSubmissionAssignmentBadge = ({ 
  className = ''
 }: { 
  className?: string; 
 }) => {
  return(<Badge
      className={`${className} ${commonStyle} bg-[#FF9999] border-[#CC7373] dark:bg-[#C72828] dark:border-[#EB4242]`}
    >
      No Submission
    </Badge> 
    );
 };

export const FeedbackAssignmentBadge = ({ 
  className = ''
 }: { 
  className?: string; 
 }) => {
  return(<Badge
      className={`${className} ${commonStyle} bg-[#AEDCE5] border-[#8CB0B8] dark:bg-[#395F66] dark:border-[#587C85]`}
    >
      Feedback
    </Badge> 
    );
 };

export const FetchedBadge = ({ 
  className = ''
 }: { 
  className?: string; 
 }) => {
  return(<Badge
      className={`${className} ${commonStyle} bg-[#ADADFA] border-[#7979B2] dark:bg-[#06066A] dark:border-[#7979B2]`}
    >
      Fetched
    </Badge> 
    );
};

export const SubmittedBadge = ({ 
  className = ''
 }: { 
  className?: string; 
 }) => {
  return(<Badge
      className={`${className} ${commonStyle} bg-[#CED662] border-[#ACB252] dark:bg-[#60651A] dark:border-[#B4BA64]`}
    >
      Submitted
    </Badge> 
    );
};
