import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function resolveFirebaseClientConfig(env: Record<string, string>) {
  const configPath = path.resolve(import.meta.dirname, 'firebase-applet-config.json');
  let fileCfg: Record<string, string> = {};
  if (fs.existsSync(configPath)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Record<string, string>;
    } catch {
      fileCfg = {};
    }
  }
  const merged = {
    projectId: env.VITE_FIREBASE_PROJECT_ID || fileCfg.projectId || '',
    appId: env.VITE_FIREBASE_APP_ID || fileCfg.appId || '',
    apiKey: env.VITE_FIREBASE_API_KEY || fileCfg.apiKey || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || fileCfg.authDomain || '',
    firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID || fileCfg.firestoreDatabaseId || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || fileCfg.storageBucket || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || fileCfg.messagingSenderId || '',
  };
  return merged.projectId && merged.apiKey && merged.firestoreDatabaseId ? merged : null;
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, import.meta.dirname, '');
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/motion')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
