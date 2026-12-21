import { Cancel01Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/icon";
import { opinions, type Opinion } from "@/demo/landing/opinions";
import { PageSection } from "@/demo/landing/page-section";
import { SectionIntro } from "@/demo/landing/section-intro";

function Exchange({ wrote, reply }: Pick<Opinion, "wrote" | "reply">) {
  return (
    <div className="min-w-0 text-s">
      <code className="block rounded-m bg-muted px-m py-s font-data text-xs wrap-anywhere text-foreground">
        {wrote.before}
        <span className="underline decoration-destructive decoration-wavy underline-offset-4">
          {wrote.flagged}
        </span>
        {wrote.after}
      </code>
      <p className="mt-s flex gap-xs px-m text-muted-foreground">
        <span
          aria-hidden="true"
          className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-destructive text-destructive-foreground"
        >
          <Icon icon={Cancel01Icon} size={10} />
        </span>
        {reply}
      </p>
    </div>
  );
}

export function OpinionsSection() {
  return (
    <PageSection>
      <SectionIntro title="Rodeo has opinions.">
        Lint and hooks enforce them. Here is something an agent might write against each one, and
        Rodeo's real reply, trimmed to fit.
      </SectionIntro>

      <ul className="mt-xl">
        {opinions.map(({ title, reason, wrote, reply, Sticker }) => (
          <li
            key={title}
            className="group/opinion grid gap-x-xxl gap-y-l py-xl divider-t lg:grid-cols-2"
          >
            <div className="flex gap-m">
              <Sticker className="size-11 shrink-0 group-hover/opinion:scale-110 group-hover/opinion:-rotate-6 motion-safe:transition motion-safe:duration-(--motion-large-duration) motion-safe:ease-(--motion-large-easing)" />
              <div>
                <h3 className="font-medium text-foreground">{title}</h3>
                <p className="mt-xxs text-s text-muted-foreground">{reason}</p>
              </div>
            </div>
            <Exchange wrote={wrote} reply={reply} />
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
