// 构建：src/ 是 Vite 工程（Vue SFC + ES 模块），产物只有一个文件：
//   dist/stiphonie-patch.js  —— 酒馆助手整段拉下来执行的 IIFE，Vue 已打进去。
//
//   npm run build    构建 + 自检（vite build && node build.js）
//   npm run check    只自检，不构建
import {defineConfig} from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';

const meta = JSON.parse(fs.readFileSync(new URL('./version.json', import.meta.url), 'utf8'));
// 这一行是热更新/加载器判断“这是不是补丁”的唯一依据，改动要同步 loader.js 和 panel/index.js
const banner = `/*! ST-iPhonie 小手机补丁 · stiphonie-patch v${meta.version} · 单文件构建，勿手改（源码在 src/） */`;

export default defineConfig({
  plugins: [vue()],
  // Vue 的编译期开关（生产模式，去掉警告和 devtools 分支）
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),   // 浏览器里没有 process：Vue 的 dev 分支必须编译期裁掉
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: false,          // packs/ 之类不在 dist，不用清
    minify: 'esbuild',
    sourcemap: false,
    lib: {
      entry: 'src/entry.js',
      name: '__stiphoniePatchBundle',
      formats: ['iife'],
      fileName: () => 'stiphonie-patch.js',
    },
    rollupOptions: {
      output: {
        extend: false,
        banner,                  // banner 在压缩之后加，不会被 esbuild 删掉
      },
    },
  },
});
