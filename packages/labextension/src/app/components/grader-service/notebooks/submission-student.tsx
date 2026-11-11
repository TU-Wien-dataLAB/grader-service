import React from "react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "../../../shadcn-components/ui/accordion";
import { TrashIcon } from "../../../../assets/trash-icon";
import { MenuBookIcon } from "../../../../assets/menu-book-icon";
import { FilePresentIcon } from "../../../../assets/file-present-icon";
import { SubfolderIcon } from "../../../../assets/subfolder-icon";
import { FolderIcon } from "lucide-react";
import type { Submission } from "../../../../model/submission";
import { IFile } from "../../../../services/local-file.service";

const formatSubmittedAt = (iso?: string) => {
  if (!iso) return "-";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} - ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const File = ({ name, nested = false }: { name: string; nested?: boolean }) => (
  <div
    className={`flex flex-row bg-card pr-2 items-center w-full overflow-hidden ${
      nested ? "pt-2 pr-1.5" : "py-2"
    }`}
  >
    {nested ? (
      <>
        <SubfolderIcon className="h-4 w-4 mr-2" />
        <FilePresentIcon className="h-4 w-4 text-secondary-foreground mr-2" />
      </>
    ) : (
      <MenuBookIcon className="h-4 w-4 text-secondary-foreground mr-2" />
    )}
    <span className="text-sm text-secondary-foreground mr-1 truncate">{name}</span>
  </div>
);

const Folder = ({ name, children }: { name: string; children?: React.ReactNode }) => (
  <div className="flex flex-col bg-card pr-1.5 py-2 w-full overflow-hidden">
    <div className="flex flex-row gap-2 items-center">
      <FolderIcon className="h-4 w-4 text-secondary-foreground fill-current" />
      <h3 className="text-sm text-secondary-foreground truncate">{name}</h3>
    </div>
    {children}
  </div>
);

// files first, then folders (same at every level)
const FileTree = ({ entries, nested = false }: { entries: IFile[]; nested?: boolean }) => {
  const files = entries.filter(e => e.type !== "directory");
  const folders = entries.filter(e => e.type === "directory");
  return (
    <>
      {files.map(f => <File key={f.path} name={f.name} nested={nested} />)}
      {folders.map(f => (
        <Folder key={f.path} name={f.name}>
          <FileTree entries={f.content ?? []} nested />
        </Folder>
      ))}
    </>
  );
};

interface SubmissionStudentProps {
  submissions: Submission[];
  onDelete?: (submission: Submission) => void;
}

export const SubmissionStudent = ({ submissions, onDelete }: SubmissionStudentProps) => {
  const sorted = [...submissions].sort(
    (a, b) => new Date(b.submitted_at ?? 0).getTime() - new Date(a.submitted_at ?? 0).getTime()
  );

  const files = ["notebook.ipynb", "report.pdf"].map(name => ({ name, path: name, type: "file" })) as IFile[];

  return (
    <Accordion type="multiple" className="w-full">
      {sorted.map(s => (
        <AccordionItem key={s.id} value={String(s.id)}>
          <AccordionTrigger
            actionIcon={
              <span onClick={e => { e.stopPropagation(); onDelete?.(s); }}>
                <TrashIcon />
              </span>
            }
          >
            {formatSubmittedAt(s.submitted_at)}
          </AccordionTrigger>
          <AccordionContent>
            <FileTree entries={files} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
};