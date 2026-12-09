import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiApp } from './src/server/app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readCliFlag(flag: string): string | undefined {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === flag && i + 1 < argv.length) {
      return argv[i + 1];
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

function resolveListenConfig(): { port: number; host: string; isProd: boolean } {
  const isProd = process.env.NODE_ENV === 'production';
  const cliHost = readCliFlag('--host') || process.env.npm_config_host;
  const host = cliHost && cliHost.trim() ? cliHost.trim() : '0.0.0.0';

  const cliPortRaw = readCliFlag('--port') || process.env.npm_config_port;
  const cliPort = cliPortRaw ? Number(cliPortRaw) : NaN;
  if (Number.isInteger(cliPort) && cliPort > 0 && cliPort < 65536) {
    return { port: cliPort, host, isProd };
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultPort = Number(process.env.DEFAULT_APP_PORT) || 3000;

  if (!isProd && Number.isInteger(envPort) && envPort > 0 && envPort === nginxPort) {
    return { port: defaultPort, host, isProd };
  }

  const port = Number.isInteger(envPort) && envPort > 0 ? envPort : defaultPort;
  return { port, host, isProd };
}

async function startServer(): Promise<void> {
  const app = createApiApp();
  const { port, host, isProd } = resolveListenConfig();
  const httpServer = http.createServer(app);

  if (!isProd) {
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        },
        appType: 'spa',
      }),
    );

    vitePromise.catch((err: unknown) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use((req, res, next) => {
      void vitePromise
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch(next);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, host, () => {
    console.log(`PharmGrid server listening on http://${host}:${port}`);
  });
}

void startServer();
