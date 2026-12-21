import { ChecksDemo } from "@/demo/landing/checks-demo";
import { PageSection } from "@/demo/landing/page-section";
import { SectionIntro } from "@/demo/landing/section-intro";

export const checksSectionId = "how-it-works";

export function ChecksSection() {
  return (
    <PageSection id={checksSectionId}>
      <SectionIntro title="The agent sees the error first.">
        Rodeo checks every edit, commit, push, and pull request. The agent fixes what fails before
        you look.
      </SectionIntro>
      <ChecksDemo className="mt-xl" />
    </PageSection>
  );
}
