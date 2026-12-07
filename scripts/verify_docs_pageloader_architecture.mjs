#!/usr/bin/env node
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { runDocsPageLoaderTargetArchitectureSuite } = require('../tests/docs/docs_pageloader_target_architecture_suite.js');
const result = runDocsPageLoaderTargetArchitectureSuite();
if (!result.ok) {
  for (const failure of result.failures || []) console.error(failure);
  process.exitCode = 1;
} else console.log('Docs PageLoader architecture check passed.');
