import { defineConfig, devices } from '@playwright/test';

const previewUrl = 'http://127.0.0.1:4173';
const gpuMode = process.env.PW_GPU_MODE === '1';

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e-artifacts',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: previewUrl,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: gpuMode
      ? { args: ['--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=vulkan'] }
      : undefined,
  },
  webServer: {
    command: 'pnpm build --outDir test-results/preview && pnpm exec vite preview --outDir test-results/preview --host 127.0.0.1 --port 4173 --strictPort',
    url: previewUrl,
    env: { VITE_ENABLE_TEST_UNLOCK: 'true' },
  },
});
