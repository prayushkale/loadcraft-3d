import { defineConfig, devices } from '@playwright/test';

const previewPort = process.env.PW_PREVIEW_PORT || '4173';
const previewUrl = `http://127.0.0.1:${previewPort}`;
const gpuMode = process.env.PW_GPU_MODE === '1';

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e-artifacts',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  workers: gpuMode ? 1 : undefined,
  use: {
    ...devices['Desktop Chrome'],
    ...(process.env.PW_CHROME_CHANNEL ? { channel: process.env.PW_CHROME_CHANNEL } : {}),
    baseURL: previewUrl,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: gpuMode
      ? { args: ['--enable-gpu', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=vulkan'] }
      : undefined,
  },
  webServer: {
    command: `pnpm build --outDir test-results/preview && pnpm exec vite preview --outDir test-results/preview --host 127.0.0.1 --port ${previewPort} --strictPort`,
    url: previewUrl,
    timeout: 120_000,
    env: { VITE_ENABLE_TEST_UNLOCK: 'true' },
  },
});
