// Tailwind config for the standalone CLI (see `task css`). Only the content
// globs matter: daisyUI is vendored as plain CSS (static/vendor/daisyui.min.css).
module.exports = {
  content: [
    "./internal/web/templates/**/*.html",
    "./internal/web/static/js/**/*.js",
  ],
  theme: {
    extend: {
      screens: {
        // Phones: narrow viewports, plus touch devices in landscape (height <= 480px). See prj/layout-rebuild-plan.md.
        phone: { raw: "(max-width: 639.98px), (max-height: 30rem) and (pointer: coarse)" },
        // A raw screen switches off Tailwind's built-in max-* variants, so the ones the templates use are defined here.
        "max-sm": { max: "639.98px" },
        "max-md": { max: "767.98px" },
        "max-lg": { max: "1023.98px" },
      },
    },
  },
};
