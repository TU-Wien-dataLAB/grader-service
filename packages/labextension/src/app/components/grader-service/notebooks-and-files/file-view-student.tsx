import React from "react";
import { DownloadIcon } from "lucide-react";
import { MenuBookIcon } from "../../../../assets/menu-book-icon";
import { SubfolderIcon } from "../../../../assets/subfolder-icon";
import { FilePresentIcon } from "../../../../assets/file-present-icon";
import { Button } from "../../../shadcn-components/ui/button";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "../../../shadcn-components/ui/accordion";
import { openInNewTab, type IFile } from "../../../../services/local-file.service";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../shadcn-components/ui/tooltip";

interface FileViewStudentProps {
  entries: IFile[];
  onDownload?: (file: IFile) => void;
}

interface FileRowProps {
  file: IFile;
  nested?: boolean;
  onDownload?: (file: IFile) => void;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
};

const FileRow = ({ file, nested = false, onDownload }: FileRowProps) => (
  <div
    className={
      nested
        ? "flex flex-row bg-card pr-2 items-center w-full h-full overflow-hidden"
        : "flex flex-row bg-card pl-4 pr-2 items-center w-full h-full overflow-hidden"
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
    
    <Button
      variant="link"
      className="h-auto text-sm font-medium text-primary underline mr-1 truncate focus:ring-0 focus:ring-offset-0 focus-visible:ring-0 focus-visible:ring-offset-0"
      onClick={() => openInNewTab(file.path)}
    >
      {file.name}
    </Button>

    {file.size && (
      <span className="text-xs font-medium text-secondary-background shrink-0">
        ({formatFileSize(file.size)})
      </span>
    )}

    <Tooltip >
      <TooltipTrigger className="ml-auto shrink-0">
        <Button
          variant="ghost"
          onClick={() => onDownload?.(file)}
          className="ml-auto shrink-0"
          aria-label={`Download ${file.name}`}
        >
          <DownloadIcon className="h-4 w-4 text-primary" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Download
      </TooltipContent>
    </Tooltip>   
  </div>
);

const FileTree = ({
  entries,
  nested = false,
  onDownload,
}: {
  entries: IFile[];
  nested?: boolean;
  onDownload?: (file: IFile) => void;
}) => {
  const files = entries.filter((e) => e.type !== "directory");
  const folders = entries.filter((e) => e.type === "directory");

  return (
    <>
      {files.map((file) => (
        <FileRow
          key={file.path}
          file={file}
          nested={nested}
          onDownload={onDownload}
        />
      ))}

      {folders.length > 0 && (
        <Accordion multiple className="w-full">
          {folders.map((folder) => (
            <AccordionItem
              key={folder.path}
              value={folder.path}
              className="mt-0 py-1 px-0 pl-4 data-open:border-l-0"
            >
              <AccordionTrigger>
                <span className="text-sm font-bold text-foreground truncate">
                  {folder.name}
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-0 [&_p:not(:last-child)]:mb-0">
                <FileTree
                  entries={folder.content ?? []}
                  nested
                  onDownload={onDownload}
                />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </>
  );
};

export const FileViewStudent = ({ entries, onDownload }: FileViewStudentProps) => (
  <div className="flex flex-col w-full">
    <FileTree entries={entries} onDownload={onDownload} />
  </div>
);