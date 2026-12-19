// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import babel from "@rolldown/plugin-babel";
import { sentryVitePlugin } from "@sentry/bundler-plugins/vite";
import { reactCompilerPreset } from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { prepareBuildIdentity } from "./scripts/gen-version.mjs";
import type { NitroConfig, RolldownConfig } from "nitro/types";
import type { ConfigEnv, Plugin } from "vite";

function readCurrentAppVersion(rootDir: string): string {
  const entries = JSON.parse(readFileSync(resolve(rootDir, "public/changelog.json"), "utf8")) as Array<{
    version?: string;
  }>;
  return entries[0]?.version ?? "0.0.0";
}

// Every Vite entry point generates current metadata, then validates the actual tree.
// Running inside an enforce:"pre" Vite plugin `config()` hook ensures direct `vite build`,
// `vite dev`, and hosting builds execute it before resolving config, while static config
// readers like `knip` do not mutate `public/version.json`.
const releaseIdentityPlugin = {
  name: "liftgo:release-identity",
  enforce: "pre" as const,
  async config() {
    const identity = await prepareBuildIdentity(process.cwd());
    return {
      define: {
        "import.meta.env.VITE_APP_VERSION": JSON.stringify(identity.version),
        "import.meta.env.VITE_APP_SOURCE_ID": JSON.stringify(identity.sourceSha256),
      },
    };
  },
};

const pdfOutput = {
  // Keep dependency initialization ordered across the lazy PDF chunks.
  strictExecutionOrder: true,
  codeSplitting: {
    groups: [
      {
        name: "pdf-fonts",
        test: /[/\\]node_modules[/\\](?:fontkit|brotli|unicode-properties)[/\\]/,
        includeDependenciesRecursively: false,
      },
      {
        name: "pdfkit",
        test: /[/\\]node_modules[/\\]pdfkit[/\\]/,
        includeDependenciesRecursively: false,
      },
      {
        name: "pdf-renderer",
        test: /[/\\]node_modules[/\\]@react-pdf[/\\]/,
        includeDependenciesRecursively: false,
        maxSize: 420_000,
      },
    ],
  },
};

const clientOutput = {
  strictExecutionOrder: true,
  codeSplitting: {
    groups: [
      ...pdfOutput.codeSplitting.groups,
      // `ui-utils` antes que `recharts` para evitar que utilidades compartidas caigan al chunk de gráficas.
      {
        name: "ui-utils",
        test: /[/\\]node_modules[/\\](?:clsx|tailwind-merge|class-variance-authority)[/\\]/,
        includeDependenciesRecursively: false,
      },
      {
        name: "recharts",
        test: /[/\\]node_modules[/\\](?:recharts|d3-[^/\\]+)[/\\]/,
        includeDependenciesRecursively: false,
      },
      {
        name: "radix",
        test: /[/\\]node_modules[/\\]@radix-ui[/\\]/,
        includeDependenciesRecursively: false,
      },
      {
        name: "date-fns",
        test: /[/\\]node_modules[/\\]date-fns[/\\]/,
        includeDependenciesRecursively: false,
      },
      {
        name: "icons",
        test: /[/\\]node_modules[/\\]lucide-react[/\\]/,
        includeDependenciesRecursively: false,
      },
    ],
  },
};

// queue v6 expects Node's EventEmitter. Its use by the PDF bundle also runs
// in browsers and PDF workers, where React PDF already uses the same shim.
function pdfQueueEvents(): Plugin {
  const require = createRequire(import.meta.url);
  const browserEvents = require.resolve("events/events.js");
  return {
    name: "liftgo:pdf-queue-events",
    enforce: "pre",
    resolveId(source, importer) {
      if (this.environment.config.consumer === "client" &&
          /^(?:node:)?events$/.test(source) &&
          /[/\\]node_modules[/\\]queue[/\\]/.test(importer ?? "")) {
        return browserEvents;
      }
    },
  };
}

// TanStack Start ships SSR, so dependency-level RSC directives are informational.
const nitroHooks: NitroConfig["hooks"] = {
  "build:config"(_nitro, buildConfig) {
    const bundler = (buildConfig.rolldown ?? buildConfig.rollup) as RolldownConfig | undefined;
    if (!bundler) return;
    const output = bundler.output;
    if (output?.codeSplitting && output.inlineDynamicImports === false) {
      delete output.inlineDynamicImports;
    }
    if (typeof output?.codeSplitting === "object") {
      for (const group of output.codeSplitting.groups ?? []) {
        if (typeof group.name === "function" && !group.debugName) group.debugName = "nitro-vendor";
      }
    }
    const warnExisting = bundler.onwarn;
    bundler.onwarn = (warning, warn) => {
      if (warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          /[/\\]node_modules[/\\]/.test("/" + warning.id) &&
          warning.message.includes('directive "use client"')) return;
      if (warnExisting) warnExisting(warning, warn);
      else warn(warning);
    };
  },
};

// Fuera del sandbox de Lovable (p. ej. GitHub Actions) nitro cae a su salida
// por defecto `.output/`, y el CI espera `dist/`. Fijamos la MISMA salida que
// el sandbox (cloudflare-module → dist/{client,server}) para que el build sea
// idéntico en local, CI y hosting. Nitro genera Wrangler con estas rutas.
const nitroConfig = {
  hooks: nitroHooks,
  preset: "cloudflare-module",
  output: {
    dir: "dist",
    serverDir: "dist/server",
    publicDir: "dist/client",
  },
  cloudflare: {
    nodeCompat: true,
    // deployConfig genera dist/server/wrangler.json (no_bundle:true + binding
    // ASSETS) y .wrangler/deploy/config.json. Lo usamos como config real de
    // preview: sin no_bundle, `wrangler dev` reempaqueta el worker.
    deployConfig: true,
  },
} satisfies NitroConfig;

const lovableConfig = defineConfig({
  tanstackStart: {
    client: { entry: "client" },
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    router: {
      routeFileIgnorePattern: "\\.test\\.tsx?$",
    },
  },
  nitro: nitroConfig,
  vite: {
    resolve: { tsconfigPaths: true },
    worker: {
      format: "es",
      plugins: () => [pdfQueueEvents()],
      rolldownOptions: { output: pdfOutput },
    },
    environments: {
      client: { build: { rolldownOptions: { output: clientOutput } } },
    },
    build: {
      sourcemap: process.env.SENTRY_AUTH_TOKEN ? "hidden" : false,
      rolldownOptions: {
        onLog(level, log, report) {
          // Relative plugin timings are profiling information, independent of build correctness.
          report(level === "warn" && log.code === "PLUGIN_TIMINGS" ? "info" : level, log);
        },
      },
    },
    plugins: [
      releaseIdentityPlugin,
      babel({
        presets: [reactCompilerPreset({ target: "19" })],
      }),
      pdfQueueEvents(),
      // ANALYZE=1 bun run build → /tmp/bundle-stats.html para auditorías de bundle.
      process.env.ANALYZE === "1" &&
        visualizer({
          filename: "/tmp/bundle-stats.html",
          template: "treemap",
          gzipSize: true,
          brotliSize: false,
        }),
      // Sourcemaps para Sentry: sólo cuando el token está presente (CI/hosting).
      process.env.SENTRY_AUTH_TOKEN &&
        sentryVitePlugin({
          org: process.env.SENTRY_ORG ?? "elogistix",
          project: process.env.SENTRY_PROJECT ?? "liftgo",
          authToken: process.env.SENTRY_AUTH_TOKEN,
          release: {
            name: `liftgo@${readCurrentAppVersion(process.cwd())}`,
            setCommits: process.env.SENTRY_RELEASE_COMMIT
              ? { repo: "hlopezb83/liftgo", commit: process.env.SENTRY_RELEASE_COMMIT, auto: false }
              : { auto: true, ignoreMissing: true, ignoreEmpty: true },
          },
          sourcemaps: {
            assets: "./dist/**",
            delete: true,
          },
          errorHandler: (err) => {
            console.warn("[sentry-vite-plugin]", err.message);
          },
          telemetry: false,
        }),
    ].filter(Boolean) as import("vite").PluginOption[],
  },
});

export default async function configureVite(env: ConfigEnv) {
  const config = await lovableConfig(env);
  return {
    ...config,
    plugins: config.plugins?.filter(
      (plugin) => !(plugin && "name" in plugin && plugin.name === "vite-tsconfig-paths"),
    ),
  };
}
