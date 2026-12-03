import { defineConfig } from 'vite';

// The blueprint editor is a second page, so the production build needs both entry points.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        editor: 'editor.html',
        exploration: 'exploration.html'
      }
    }
  }
});
