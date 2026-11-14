import { agentNative } from "@agent-native/core/vite";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

const reactRouterPlugins = reactRouter as unknown as () => any[];
const agentNativePlugins = agentNative as unknown as (
  options?: Parameters<typeof agentNative>[0],
) => any[];

const bundleInServer = [
  /^@agent-native\/creative-context(?:\/|$)/,
  // opentype.js publishes a CJS main without named exports. Vite's SSR module
  // runner loads that build unless the package is bundled.
  "opentype.js",
];

export default defineConfig({
  server: { host: "127.0.0.1" },
  ssr: { noExternal: bundleInServer },
  // Nitro's SSR service has its own Vite environment. Bundle this package there
  // so Vite resolves the extensionless imports in its published ESM client.
  environments: {
    ssr: {
      resolve: { noExternal: bundleInServer },
    },
    nitro: {
      resolve: { noExternal: bundleInServer },
    },
  },
  plugins: [
    ...reactRouterPlugins(),
    ...agentNativePlugins({
      port: 8100,
      ssrStubs: ["shiki"],
    }),
  ],
});
