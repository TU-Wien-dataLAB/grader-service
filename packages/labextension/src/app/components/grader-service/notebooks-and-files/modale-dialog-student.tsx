import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../../shadcn-components/ui/dialog';
import { Button } from '../../../shadcn-components/ui/button';

interface IDeleteDialog {
    title: string;
    description: string;
    actionDescription: string;
    doAction: () => void | Promise<void>;
    openDialog: boolean;
    setOpenDialog: React.Dispatch<React.SetStateAction<boolean>>;
}

export const ModaleDialog = (props: IDeleteDialog) => {
    
    return (
        <Dialog open={props.openDialog} onOpenChange={props.setOpenDialog}>
        <DialogContent>
            <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            </DialogHeader>
            <div
            className={
                'flex flex-col p-6 gap-4 items-start self-stretch border-t border-border'
            }
            >
            <p className="w-full">
                {props.description}
            </p>
            </div>
            <DialogFooter>
            <Button
                type={'button'}
                variant={'default'}
                interactive={false}
                onClick={() => {
                props.setOpenDialog(false);
                props.doAction();
                }}
            >
                {props.actionDescription}
            </Button>
            <Button
                type={'button'}
                variant={'outline'}
                onClick={() => props.setOpenDialog(false)}
                autoFocus
            >
                Cancel
            </Button>
            </DialogFooter>
        </DialogContent>
        </Dialog>
    );
};
