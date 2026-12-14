/** @type {import('postcss-load-config').Config} */
// Tailwind CSS v4 must use its dedicated PostCSS plugin package.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
