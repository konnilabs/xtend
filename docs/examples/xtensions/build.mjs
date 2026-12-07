import { build } from 'esbuild';
await build({
  entryPoints: ['client.mjs'], outfile: 'dist/browser.mjs',
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022',
  minify: true, define: { 'process.env.NODE_ENV': '"production"' },
  external: ['./xtend.maraca.mjs', './runtime/*']
});
