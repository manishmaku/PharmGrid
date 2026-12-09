import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

function isValidFirebaseEnvValue(val: string, kind: 'projectId' | 'apiKey'): boolean {
  if (!val || /^(MY_|YOUR_|REPLACE_|PLACEHOLDER|remixed-project-id)/i.test(val)) {
    return false;
  }
  if (kind === 'projectId') {
    return /^[a-z0-9-]{4,64}$/.test(val);
  }
  return val.length >= 16 && !/\s|["']/.test(val);
}

function resolveFirebaseClientConfig(env: Record<string, string>) {
  const projectId = (env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const apiKey = (env.VITE_FIREBASE_API_KEY || '').trim();
  if (!isValidFirebaseEnvValue(projectId, 'projectId') || !isValidFirebaseEnvValue(apiKey, 'apiKey')) {
    return null;
  }

  return {
    projectId,
    apiKey,
    authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`).trim(),
    firestoreDatabaseId: (env.VITE_FIREBASE_DATABASE_ID || '(default)').trim(),
    storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim(),
    appId: (env.VITE_FIREBASE_APP_ID || '').trim(),
    messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, '');
  const firebaseClientConfig = resolveFirebaseClientConfig(env);

  return {
    define: {
      __PHARMGRID_FIREBASE_CONFIG__: JSON.stringify(firebaseClientConfig),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id: string): string | undefined {
            if (id.includes('node_modules/@firebase/firestore')) {
              return 'vendor-firestore';
            }
            if (id.includes('node_modules/@firebase/auth')) {
              return 'vendor-firebase-auth';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase-core';
            }
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/motion')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
