import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build as esbuild } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { defineConfig, Plugin } from 'vite';

const ROOT_DIR = import.meta.dirname;

/**
 * 构建完成后使用 esbuild 将 MV3 后台脚本（ESM）与内容脚本（IIFE）打包为独立单文件。
 * 原因：Chrome MV3 content_scripts 不支持顶层 ES import，若由 Rollup 拆共享 chunk 会导致注入报错。
 */
function buildExtensionScriptsPlugin(): Plugin {
  return {
    name: 'build-chrome-extension-scripts',
    apply: 'build',
    async closeBundle(error?: Error): Promise<void> {
      if (error) return;

      const distDir = path.resolve(ROOT_DIR, 'dist');

      // 清理仅用于开发参考的 AI Studio 文档与大图，保持 Chrome 扩展包轻量
      const unusedDocsDir = path.resolve(distDir, 'assets/aistudio');
      if (fs.existsSync(unusedDocsDir)) {
        fs.rmSync(unusedDocsDir, { recursive: true, force: true });
      }

      await Promise.all([
        esbuild({
          entryPoints: [path.resolve(ROOT_DIR, 'src/extension/background.ts')],
          outfile: path.resolve(distDir, 'background.js'),
          bundle: true,
          format: 'esm',
          platform: 'browser',
          target: 'chrome116',
          minify: true,
        }),
        esbuild({
          entryPoints: [path.resolve(ROOT_DIR, 'src/extension/contentReader.ts')],
          outfile: path.resolve(distDir, 'content_reader.js'),
          bundle: true,
          format: 'iife',
          platform: 'browser',
          target: 'chrome116',
          minify: true,
        }),
      ]);
    },
  };
}

export default defineConfig(() => {
  return {
    // 使用相对路径确保在 chrome-extension://<id>/sidepanel.html 中所有静态资源都能正确加载
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      buildExtensionScriptsPlugin(),
    ],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          sidepanel: path.resolve(ROOT_DIR, 'sidepanel.html'),
        },
      },
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': ROOT_DIR,
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
