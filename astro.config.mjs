import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  // Astro 7 defaults to JSX whitespace rules, which drop the space where a line
  // breaks before an inline link or emphasis ("for<em>chanting</em>").
  compressHTML: true,
});
