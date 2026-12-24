import { sentryVitePlugin } from "@sentry/bundler-plugins/vite";
import type { Plugin } from "vite";

export function configureSentryBuild(env: NodeJS.ProcessEnv, readAppVersion: () => string) {
  const keepBrowserMaps = env.SENTRY_LOCAL_SOURCEMAPS === "1";
  const authToken = keepBrowserMaps ? undefined : env.SENTRY_AUTH_TOKEN;
  const sourcemap: "hidden" | false = authToken ? "hidden" : false;
  // Vite only retains the final debugId comment with source maps enabled. The plugin drops
  // the map assets before output in hosting, preserving the same JavaScript as a local build.
  const browserSourcemap = "hidden" as const;

  const plugins: Plugin[] = sentryVitePlugin({
    telemetry: false,
    ...(authToken ? {
      org: env.SENTRY_ORG ?? "elogistix",
      project: env.SENTRY_PROJECT ?? "liftgo",
      authToken,
      release: {
        name: `liftgo@${readAppVersion()}`,
        setCommits: env.SENTRY_RELEASE_COMMIT
          ? { repo: "hlopezb83/liftgo", commit: env.SENTRY_RELEASE_COMMIT, auto: false }
          : { auto: true, ignoreMissing: true, ignoreEmpty: true },
      },
      sourcemaps: { assets: "./dist/**", delete: true },
      errorHandler: (error) => console.warn("[sentry-vite-plugin]", error.message),
    } : {
      // Hosting and local reconstruction stamp the same client chunks without sending anything.
      injectModuleVersions: false,
      release: { inject: false, create: false, finalize: false, setCommits: false },
      sourcemaps: { upload: false, injectDebugIds: true, delete: !keepBrowserMaps },
    }),
  }).map((plugin): Plugin => ({
    ...plugin,
    apply: "build",
    ...(authToken ? {} : { applyToEnvironment: (environment) => environment.name === "client" }),
  }));

  return { sourcemap, browserSourcemap, plugins };
}
