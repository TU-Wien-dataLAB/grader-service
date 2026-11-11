import * as React from "react"
import { ChevronDownIcon} from "lucide-react"
import { Accordion as AccordionPrimitive } from "radix-ui"

import { cn } from "../../lib/utils"
import { Button } from "./button"

function Accordion({
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Root>) {
  return <AccordionPrimitive.Root 
    data-slot="accordion" {...props} 
  />
}

function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn("mt-2 py-3 px-4 bg-card data-[state=closed]:border-l-0 data-[state=open]:border-l-2 data-[state=open]:border-l-primary", className)}
      {...props}
    />
  );
}

type AccordionTriggerProps = React.ComponentProps<typeof AccordionPrimitive.Trigger> & {
  actionIcon?: React.ReactNode;
  onActionClick?: React.MouseEventHandler<HTMLButtonElement>;
  actionLabel?: string;
};

function AccordionTrigger({
  className,
  children,
  actionIcon,
  onActionClick,
  actionLabel = 'Action',
  ...props
}: AccordionTriggerProps) {
  return (
    <AccordionPrimitive.Header className="flex items-center justify-between bg-[#F5F5F5] text-primary gap-2 px-4">
      <ChevronDownIcon
        data-slot="accordion-trigger-icon"
        className="pointer-events-none size-4 text-primary shrink-0 group-aria-expanded/accordion-trigger:hidden"
      />
      <ChevronUpIcon
        data-slot="accordion-trigger-icon"
        className="pointer-events-none hidden size-4 text-primary shrink-0 group-aria-expanded/accordion-trigger:inline"
      />
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "flex flex-1 items-start gap-4 rounded-md text-left text-sm text-primary font-medium transition-all outline-none hover:underline focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&[data-state=open]>svg]:rotate-180",
          className
        )}
        {...props}
      >
        <ChevronDownIcon className="pointer-events-none size-4 shrink-0 translate-y-0.5 text-primary transition-transform duration-200" />
        {children}
      </AccordionPrimitive.Trigger>
       {actionIcon && (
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
      <div className={cn(className)}>{children}</div>
    </AccordionPrimitive.Content>
  )
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
