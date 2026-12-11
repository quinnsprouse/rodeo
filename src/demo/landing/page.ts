import type { Page } from "@/config/pages";
import { repository, site } from "@/config/site";
import { website } from "@/lib/structured-data";

export const homePage: Page = {
  title: site.title,
  description: site.description,
  listed: true,
  structuredData: ({ url, description, author }) => ({
    "@context": "https://schema.org",
    "@graph": [
      website({ url, description }),
      {
        "@type": "SoftwareSourceCode",
        name: site.name,
        description,
        url,
        codeRepository: repository,
        programmingLanguage: "TypeScript",
        runtimePlatform: "Node.js",
        license: "https://opensource.org/license/mit",
        author,
      },
    ],
  }),
};
