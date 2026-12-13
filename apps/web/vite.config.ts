import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const workspaceRoot = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig(({ mode }) => {
  const { API_PORT = '3000' } = loadEnv(mode, workspaceRoot, 'API_PORT');

  return {
    envDir: workspaceRoot,
    plugins: [react(), tailwindcss()],
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 800,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('/three/') || id.includes('\\three\\')) {
                return 'vendor-three';
              }
              if (
                id.includes('@react-three') ||
                id.includes('postprocessing')
              ) {
                return 'vendor-r3f';
              }
              if (id.includes('/gsap/') || id.includes('\\gsap\\')) {
                return 'vendor-gsap';
              }
              if (
                id.includes('/react/') ||
                id.includes('\\react\\') ||
                id.includes('react-dom') ||
                id.includes('react-router') ||
                id.includes('@tanstack/react-query')
              ) {
                return 'vendor-react';
              }
            }
            return undefined;
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${API_PORT}` },
    },
  };
});
