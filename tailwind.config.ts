import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        blink: {
          background: "#070b14",
          surface: "#0d1422",
          blue: "#438cff",
          cyan: "#42d8e8",
        },
      },
    },
  },
  plugins: [],
};

export default config;
