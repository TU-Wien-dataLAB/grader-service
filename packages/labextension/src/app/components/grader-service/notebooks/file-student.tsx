import React from "react";
import { BookOpenText, DownloadIcon } from "lucide-react";

export const FileStudent = () => {
    return (
        <div className={'flex flex-row bg-card pl-4 pr-1.5 py-2 items-center w-full h-full overflow-hidden'}>
            <BookOpenText className="h-4 w-4 text-primary mr-2" />
            <span className="text-sm font-medium text-primary underline mr-1">notebook.ipynb</span>
            <span className="text-xs font-medium text-secondary-background">(30 MB)</span>
            <DownloadIcon className="h-4 w-4 text-primary ml-auto" />
        </div>
    );
}