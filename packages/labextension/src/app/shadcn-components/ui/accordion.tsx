import * as React from 'react';
import { Accordion as AccordionPrimitive } from '@base-ui/react/accordion';
import { cn } from '../../lib/utils';
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import { Button } from "./button";
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';


function Accordion({ className, ...props }: AccordionPrimitive.Root.Props) {
  return (
    <AccordionPrimitive.Root
      data-slot="accordion"
      className={cn('', className)}
      {...props}
    />
  );
}

function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn("mt-2 py-3 px-4 bg-card data-closed:border-l-0 data-open:border-l-2 data-open:border-l-primary", className)}      
      {...props}
    />
  );
}

type AccordionTriggerProps = React.ComponentProps<typeof AccordionPrimitive.Trigger> & {
  iconToolTip?: React.ReactNode;
  actionIcon?: React.ReactNode;
  onActionClick?: React.MouseEventHandler<HTMLButtonElement>;
  actionLabel?: string;
};

function AccordionTrigger({
  className,
  children,
  actionIcon,
  iconToolTip,
  onActionClick,
  actionLabel = 'Action',
  ...props
}: AccordionTriggerProps) {
  const icons = (
    <>
      <ChevronDownIcon
        data-slot="accordion-trigger-icon"
        className="size-4 shrink-0 text-primary group-data-disabled/accordion-trigger:text-border group-aria-expanded/accordion-trigger:hidden"
      />
      <ChevronUpIcon
        data-slot="accordion-trigger-icon"
        className="hidden size-4 shrink-0 text-primary group-data-disabled/accordion-trigger:text-border group-aria-expanded/accordion-trigger:inline"
      />
    </>
  );
  return (
    <AccordionPrimitive.Header className="flex items-center justify-between text-primary gap-2">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "group/accordion-trigger flex flex-1 items-start gap-4 rounded-md text-left text-sm text-primary font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-disabled:pointer-events-none data-disabled:opacity-50",
          className
        )}
        {...props}
      >
        {iconToolTip? (
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="pointer-events-auto inline-flex shrink-0 items-center" />
              }
            >
              {icons}
            </TooltipTrigger>
            <TooltipContent>{iconToolTip}</TooltipContent>
          </Tooltip>
        ): (
          icons
        )}
        {children}
      </AccordionPrimitive.Trigger>

       {actionIcon && (
        <Tooltip>
          <TooltipTrigger>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={actionLabel}
              onClick={onActionClick}
              className="size-6 shrink-0 text-primary [&_svg]:size-4"
            >
              {actionIcon}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {actionLabel}
          </TooltipContent>
        </Tooltip>
        
      )}
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: AccordionPrimitive.Panel.Props) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-content"
      className="overflow-hidden text-sm data-open:animate-accordion-down data-closed:animate-accordion-up"
      {...props}
    >
      <div
        className={cn(
          'h-(--accordion-panel-height) pt-0 pb-2.5 data-ending-style:h-0 data-starting-style:h-0 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4',
          className
        )}
      >
        {children}
      </div>
    </AccordionPrimitive.Panel>
  );
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
