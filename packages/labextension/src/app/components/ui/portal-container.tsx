import * as React from 'react';
import { cn } from '../../lib/utils';

// undefined: no provider, so portals fall back to document.body
// null: provider present, but its container has not mounted yet
export const PortalContainerContext = React.createContext<
  HTMLElement | null | undefined
>(undefined);
export const usePortalContainer = () =>
  React.useContext(PortalContainerContext);

export function PortalContainer({
  children,
  className
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [container, setContainer] = React.useState<HTMLElement | null>(null);
  return (
    <div
      ref={setContainer}
      className={cn('relative h-full w-full overflow-hidden', className)}
    >
      <PortalContainerContext.Provider value={container}>
        {children}
      </PortalContainerContext.Provider>
    </div>
  );
}
