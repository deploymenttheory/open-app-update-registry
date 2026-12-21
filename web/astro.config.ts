import { defineConfig } from 'astro/config';
import { loadSnapshot } from './src/lib/snapshot.ts';

export default defineConfig({
  integrations: [{
    name: 'validate-registry-snapshot',
    hooks: {
      'astro:config:setup': ({ command }) => {
        // Page rendering happens after Astro has already written static assets.
        if (command === 'build') loadSnapshot();
      },
    },
  }],
});
