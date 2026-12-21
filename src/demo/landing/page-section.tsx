import type { ReactNode } from "react";

export function PageSection({ id, children }: { id?: string | undefined; children: ReactNode }) {
  return (
    <section id={id} className="px-l py-xxl sm:px-xl sm:py-20">
      <div className="mx-auto w-full max-w-4xl">{children}</div>
    </section>
  );
}
