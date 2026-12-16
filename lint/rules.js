import { definePlugin } from "vite-plus/lint/plugins";

import { featureBoundaries } from "./rules/feature-boundaries.js";
import { noBroadHasVariants } from "./rules/no-broad-has-variants.js";
import { noComments } from "./rules/no-comments.js";
import { noDisableDirectives } from "./rules/no-disable-directives.js";
import { noEffects } from "./rules/no-effects.js";
import { noFreshStoreSnapshot } from "./rules/no-fresh-store-snapshot.js";
import { noHeavyMotionImports } from "./rules/no-heavy-motion-imports.js";
import { noImportMetaEnv } from "./rules/no-import-meta-env.js";
import { noLayoutTransitionClasses } from "./rules/no-layout-transition-classes.js";
import { noManualMemoization } from "./rules/no-manual-memoization.js";
import { noModuleScopeBrowserGlobals } from "./rules/no-module-scope-browser-globals.js";
import { noModuleScopeWorkerIo } from "./rules/no-module-scope-worker-io.js";
import { noOffThemeClasses } from "./rules/no-off-theme-classes.js";
import { noPromiseCreatedInRender } from "./rules/no-promise-created-in-render.js";
import { noRaisedTestTimeout } from "./rules/no-raised-test-timeout.js";
import { noStateFromProps } from "./rules/no-state-from-props.js";
import { noWholeIconPackImport } from "./rules/no-whole-icon-pack-import.js";
import { noWindowNavigation } from "./rules/no-window-navigation.js";
import { pageContract } from "./rules/page-contract.js";
import { routerStateRequiresSelect } from "./rules/router-state-requires-select.js";
import { serverFnRequiresValidator } from "./rules/server-fn-requires-validator.js";
import { storeRequiresServerSnapshot } from "./rules/store-requires-server-snapshot.js";
import { submitRequiresAgentConfirm } from "./rules/submit-requires-agent-confirm.js";

const BROWSER_AND_OS_CAUSES = [
  "browser",
  "chrome",
  "chromium",
  "safari",
  "webkit",
  "firefox",
  "ios",
  "ipados",
  "android",
  "macos",
  "windows",
  "linux",
];
const WEB_STANDARD_CAUSES = [
  "html",
  "css",
  "dom",
  "svg",
  "spec",
  "specification",
  "rfc",
  "whatwg",
  "w3c",
  "ecmascript",
  "iso",
  "ieee",
  "wcag",
  "aria",
  "csp",
  "cors",
  "unicode",
];
const RUNTIME_AND_HOST_CAUSES = [
  "node",
  "nodejs",
  "v8",
  "deno",
  "bun",
  "workerd",
  "vercel",
  "cloudflare",
  "netlify",
  "heroku",
  "aws",
  "azure",
  "gcp",
  "docker",
  "kubernetes",
  "nginx",
];
const DATA_STORE_CAUSES = [
  "postgres",
  "postgresql",
  "mysql",
  "sqlite",
  "sql",
  "redis",
  "mongodb",
  "mongo",
  "dynamodb",
  "elasticsearch",
  "kafka",
  "s3",
  "indexeddb",
];
const PROTOCOL_AND_FORMAT_CAUSES = [
  "http",
  "websocket",
  "tls",
  "ssl",
  "dns",
  "smtp",
  "oauth",
  "oidc",
  "jwt",
  "json",
  "xml",
  "yaml",
  "csv",
  "utf",
  "posix",
];
const TIME_CAUSES = ["utc", "time zone", "daylight", "iana"];
const SERVICE_CAUSES = [
  "stripe",
  "paypal",
  "shopify",
  "github",
  "gitlab",
  "google",
  "apple",
  "microsoft",
  "supabase",
  "firebase",
  "auth0",
  "okta",
  "twilio",
  "sendgrid",
  "mailgun",
  "postmark",
  "sentry",
  "datadog",
  "posthog",
  "openai",
  "anthropic",
  "algolia",
  "discord",
];
const DEPENDENCY_DISPLAY_NAMES = ["ui sdk", "tailwind"];
const KNOWN_CAUSES = [
  ...BROWSER_AND_OS_CAUSES,
  ...WEB_STANDARD_CAUSES,
  ...RUNTIME_AND_HOST_CAUSES,
  ...DATA_STORE_CAUSES,
  ...PROTOCOL_AND_FORMAT_CAUSES,
  ...TIME_CAUSES,
  ...SERVICE_CAUSES,
  ...DEPENDENCY_DISPLAY_NAMES,
];
export const pluginName = "rodeo";

export const defaultCommentOptions = { cause: "required", minWords: 6, maxWords: 30 };

export const rules = {
  "page-contract": pageContract,
  "feature-boundaries": featureBoundaries,
  "no-disable-directives": noDisableDirectives,
  "no-comments": noComments({ defaultOptions: defaultCommentOptions, knownCauses: KNOWN_CAUSES }),
  "no-import-meta-env": noImportMetaEnv,
  "server-fn-requires-validator": serverFnRequiresValidator,
  "no-state-from-props": noStateFromProps,
  "no-effects": noEffects,
  "no-module-scope-browser-globals": noModuleScopeBrowserGlobals,
  "no-module-scope-worker-io": noModuleScopeWorkerIo,
  "no-window-navigation": noWindowNavigation,
  "no-off-theme-classes": noOffThemeClasses,
  "no-manual-memoization": noManualMemoization,
  "no-heavy-motion-imports": noHeavyMotionImports,
  "no-raised-test-timeout": noRaisedTestTimeout,
  "store-requires-server-snapshot": storeRequiresServerSnapshot,
  "submit-requires-agent-confirm": submitRequiresAgentConfirm,
  "no-broad-has-variants": noBroadHasVariants,
  "no-fresh-store-snapshot": noFreshStoreSnapshot,
  "no-layout-transition-classes": noLayoutTransitionClasses,
  "no-promise-created-in-render": noPromiseCreatedInRender,
  "no-whole-icon-pack-import": noWholeIconPackImport,
  "router-state-requires-select": routerStateRequiresSelect,
};

export default definePlugin({ meta: { name: pluginName }, rules });
