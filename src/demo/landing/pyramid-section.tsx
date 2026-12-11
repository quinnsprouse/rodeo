import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { useRef } from "react";

import { Icon } from "@/components/icon";
import { ExternalLink } from "@/demo/external-link";
import { PageSection } from "@/demo/landing/page-section";
import { links } from "@/demo/links";
import { PyramidDiagram } from "@/demo/pyramid-diagram";
import { usePlayOnView } from "@/hooks/use-play-on-view";

export const pyramidSectionId = "how-it-works";

export function PyramidSection() {
  const figure = useRef<HTMLDivElement>(null);
  const playback = usePlayOnView(figure);

  return (
    <PageSection id={pyramidSectionId}>
      <h2 className="font-brand text-l font-heavy text-foreground">
        Start with code you want the agent to copy.
      </h2>
      <p className="mt-s max-w-[520px] text-muted-foreground">
        Agents copy the patterns they find. Fix a bug in a shared component and every page that uses
        it benefits. Give the agent a way to replay the bug and it can check its own work. You can
        spend the review deciding whether the change feels right.
      </p>

      <PyramidDiagram ref={figure} size="full" playback={playback} className="mt-xl" />

      <p className="mt-xl text-s text-muted-foreground">
        Adapted from{" "}
        <ExternalLink
          href={links.trustPyramid}
          className="group/link inline-flex items-center gap-xxs text-foreground underline decoration-neutral-4 underline-offset-4 transition-colors duration-(--motion-duration) ease-(--motion-easing) hover:decoration-foreground"
        >
          Lauren Tan's trust pyramid
          <Icon
            icon={ArrowUpRight01Icon}
            className="size-3 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 motion-safe:transition-transform motion-safe:duration-(--motion-duration) motion-safe:ease-(--motion-easing)"
            aria-hidden="true"
          />
        </ExternalLink>
      </p>
    </PageSection>
  );
}
