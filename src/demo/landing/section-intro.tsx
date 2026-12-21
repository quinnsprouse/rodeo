import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SectionIntro({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("max-w-xl", className)}>
      <h2 className="font-brand text-l font-heavy tracking-xs text-balance text-foreground sm:text-xl">
        {title}
      </h2>
      <p className="mt-s text-muted-foreground">{children}</p>
    </div>
  );
}
