import React from "react";
import { DownloadIcon } from "lucide-react";
import { MenuBookIcon } from "../../../../assets/menu-book-icon";
import { SubfolderIcon } from "../../../../assets/subfolder-icon";
import { FilePresentIcon } from "../../../../assets/file-present-icon";
import { Button } from "../../../shadcn-components/ui/button";

interface FileStudentProps {
  name: string;
  size?: string; 
  nested?: boolean; 
  onDownload?: () => void;
}

export const FileStudent = ({ name, size, nested = false, onDownload }: FileStudentProps) => {
  return (
    <div
      className={
        nested
          ? 'flex flex-row bg-card pr-2 items-center w-full h-full overflow-hidden'
          : 'flex flex-row bg-card pl-4 pr-2 items-center w-full h-full overflow-hidden'
      }
    >
      {nested ? (
        <>
          <SubfolderIcon className="h-4 w-4 mr-2" />
          <FilePresentIcon className="h-4 w-4 text-primary mr-2" />
        </>
      ) : (
        <MenuBookIcon className="h-4 w-4 text-primary mr-2" />
      )}

      <span className="text-sm font-medium text-primary underline mr-1 truncate">{name}</span>
      {size && <span className="text-xs font-medium text-secondary-background shrink-0">({size})</span>}

      <Button variant="ghost" onClick={onDownload} className="ml-auto shrink-0" aria-label={`Download ${name}`}>
        <DownloadIcon className="h-4 w-4 text-primary" />
      </Button>
    </div>
  );
};