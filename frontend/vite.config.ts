import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Serves `api/*.ts` Web-standard handlers in dev, the same way Vercel runs
 * them in production, so `npm run dev` is the whole stack.
 */
function apiRoutes(): Plugin {
  return {
    name: "pulsar-api-routes",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = req.url?.match(/^\/api\/([a-z-]+)(\?.*)?$/);
        if (!match) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${match[1]}.ts`);
          const handler = mod[req.method ?? "GET"];
          if (typeof handler !== "function") {
            res.statusCode = 405;
            return res.end();
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const body = Buffer.concat(chunks);
          const response: Response = await handler(
            new Request(`http://localhost${req.url}`, {
              method: req.method,
              headers: req.headers as Record<string, string>,
              body: body.length ? body : undefined,
            }),
          );
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Expose server-only secrets (ENOKI_PRIVATE_KEY) to the dev API routes.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
  return {
    plugins: [react(), apiRoutes()],
    build: {
      target: "es2022",
      sourcemap: true,
      rollupOptions: {
        output: {
          // Long-lived vendor chunks: app deploys don't bust SDK caches.
          manualChunks: {
            react: ["react", "react-dom", "react-router-dom", "@tanstack/react-query"],
            sui: ["@mysten/sui/grpc", "@mysten/sui/graphql", "@mysten/sui/transactions", "@mysten/sui/bcs"],
            wallet: ["@mysten/dapp-kit-react", "@mysten/enoki"],
            seal: ["@mysten/seal"],
            motion: ["motion/react"],
          },
        },
      },
    },
    test: { environment: "node", include: ["src/**/*.test.ts", "api/**/*.test.ts"] },
  };
});
