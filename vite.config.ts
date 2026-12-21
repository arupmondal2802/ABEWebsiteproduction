import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'url';
import { devApiPlugin } from './lib/devApiMiddleware.js';

// FIX: __dirname is not available in ESM, so we define it manually.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const serverEnvKeys = [
      'DATABASE_URL',
      'NEON_DATABASE_URL',
      'SESSION_SECRET',
      'ADMIN_PASSWORD_HASH',
      'MSG91_AUTH_KEY',
      'RAZORPAY_KEY_ID',
      'RAZORPAY_KEY_SECRET',
      'CRM_WEBHOOK_API_KEY',
      'GOOGLE_MAPS_API_KEY',
    ];
    for (const key of serverEnvKeys) {
      if (!process.env[key] && env[key]) {
        process.env[key] = env[key];
      }
    }
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        strictPort: true,
        allowedHosts: true,
        hmr: false,
        watch: process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: [
                '**/node_modules/**',
                '**/.git/**',
                '**/.aistudio/**',
                '**/.gmp_cache/**',
                '**/db/**',
                '**/dist/**',
                '**/public/**',
                '**/scripts/**',
                '**/worker/**',
              ],
            },
      },
      plugins: [devApiPlugin()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GOOGLE_MAPS_API_KEY': JSON.stringify(
          (!env.GOOGLE_MAPS_API_KEY || env.GOOGLE_MAPS_API_KEY === 'placeholder' || env.GOOGLE_MAPS_API_KEY.includes('placeholder'))
            ? 'AIzaSyCKvKnwuiCfVbgmFgAp_EP17GV9PuGvy5M'
            : env.GOOGLE_MAPS_API_KEY
        )
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
