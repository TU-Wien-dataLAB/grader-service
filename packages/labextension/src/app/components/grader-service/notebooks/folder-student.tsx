import React from "react";
import { FileStudent } from "./file-student";
import { SubfolderIcon } from "../../../../assets/subfolder-icon";

export const FolderStudent = () => {
    return (
        <div className={'flex flex-col bg-card pl-4 pr-1.5 py-2 w-full h-full overflow-hidden'}>
            <h3 className="text-sm font-bold text-foreground">Folder1_Abgabe_Hoffmann_Lina</h3>
            <SubfolderIcon className="h-4 w-4" />
            <FileStudent />
        </div>
    );
}