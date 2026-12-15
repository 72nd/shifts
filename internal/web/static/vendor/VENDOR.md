# Vendored third-party assets

No npm: these files are copied into the repository and served from the embedded filesystem. This list records what each file is, so an update or an audit is reproducible. Update a file by replacing it, then update version and hash here (`shasum -a 256 <file>`).

| File | What | Version | SHA-256 |
|---|---|---|---|
| `alpine.js`, `alpine.min.js` | Alpine.js core | 3.15.12 (from `version:` in `alpine.js`) | `alpine.js` e0b7ae00…8a03db, `alpine.min.js` 57b37d7c…036a3f |
| `alpine-i18n.js`, `alpine-i18n.min.js` | Alpine i18n plugin | 2.5.3 (from `version:` in `alpine-i18n.js`) | `alpine-i18n.js` 95e5a430…2e593c6, `alpine-i18n.min.js` 480538db…d0782d |
| `alpine-sort.min.js` | Alpine sort plugin, bundles SortableJS | SortableJS 1.15.2 (banner string in the file); plugin version not recorded in the file | 94f402cc…1dadbac |
| `daisyui.min.css` | daisyUI full stylesheet, minified by jsDelivr | 4.7.2 (header: `/npm/daisyui@4.7.2/dist/full.css`). The 4.x line is superseded by 5.x; an upgrade changes class names and themes, so it is a UI task. | 42e0863e…5b0bed |
| `pdfmake/pdfmake.min.js` | pdfmake, PDF export in the browser | 0.3.16 (banner) | 28badb36…a35e4 |
| `pdfmake/vfs_fonts.js` | Roboto fonts as base64 for pdfmake | belongs to the pdfmake release above | f3db5ac3…fcfd5c4 |

Full hashes (checked 2026-12-15):

```
e0b7ae001e0244fa8d2d0f13cec4ebd6ed3e0842a56128efcd15832d3a8a03db  alpine.js
57b37d7cae9a27d965fdae4adcc844245dfdc407e655aee85dcfff3a08036a3f  alpine.min.js
95e5a43026c0097da922e520bb5413efde561cf23cab3b6e7a5c1c8072e593c6  alpine-i18n.js
480538db89d8dd72a59ac12f1fcd1c21dd99235f70c4b2204c385892d9d0782d  alpine-i18n.min.js
94f402ccd0537f9aa356b9b6a4c9b3fa346886cfd07e09792d005b3061dadbac  alpine-sort.min.js
42e0863e3aee735caf85be1279447b8650c02a8c695c238643940a175e5b0bed  daisyui.min.css
28badb36711234eadc7b7e02fbf645de1a33ded496db18fb975fd82d888a35e4  pdfmake/pdfmake.min.js
f3db5ac36ce8c9a6a3f55d5d00c2a0e21a3d7698db149dff22f4e670ffcfd5c4  pdfmake/vfs_fonts.js
```

Notes:

- The download URLs were not recorded when the files were added. For daisyUI the header names the npm path on jsDelivr. Record the source URL here with every future update.
- No scripts, styles or fonts are loaded from external hosts at runtime, so Subresource Integrity is not needed.
- Check the versions against the projects' security advisories before a release (Alpine.js, SortableJS, pdfmake, daisyUI).
