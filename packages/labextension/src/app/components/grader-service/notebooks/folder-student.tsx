import React from "react";

interface FolderStudentProps {
  name: string;
  children?: React.ReactNode; 
}

export const FolderStudent = ({ name, children }: FolderStudentProps) => {
  return (
    <div className="flex flex-col bg-card pl-4 w-full h-full overflow-hidden">
      <h3 className="text-sm py-1 font-bold text-foreground truncate">{name}</h3>
      {children}
    </div>
  );
};