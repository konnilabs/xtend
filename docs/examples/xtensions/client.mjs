import * as React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import { version as reactDOMVersion } from 'react-dom';
import * as Vue from 'vue';
// These paths are relative to the emitted dist/browser.mjs.
import { createXtendMaraca } from './xtend.maraca.mjs';
import { createNativeFabric } from './runtime/xtend-maraca-native-view.mjs';

const fabric = createNativeFabric();
const app = createXtendMaraca();
const status = document.getElementById('status');
try {
  await app.boot({
    root: document.getElementById('xtend-maraca-root'), fabric,
    xtensions: {
      grants: { gallery: {}, reviews: {} },
      loadPeerGroup({ group }) {
        if (group.framework === 'react') return { React, ReactDOM: { ...ReactDOMClient, version: reactDOMVersion } };
        if (group.framework === 'vue') return { Vue };
        throw new Error('Undeclared framework peer group.');
      }
    }
  });
  status.textContent = 'Ready: change Image or Sort.';
} catch (error) {
  status.textContent = error.message;
  await app.dispose(); fabric.dispose();
  throw error;
}
window.addEventListener('pagehide', async () => {
  try { await app.dispose(); } finally { fabric.dispose(); }
}, { once: true });
