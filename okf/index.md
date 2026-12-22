---
okf_version: "0.3"
title: "oriz-tools-media-img knowledge"
description: "Repository scope, commands, and navigation for oriz-tools-media-img within the ORIZ site family."
license: AGPL-3.0-or-later
---

# oriz-tools-media-img knowledge

Client-side image toolkit: resize, crop, compress, convert (png/jpeg/webp), EXIF strip. 100% in-browser, no upload.

## Scope and ownership

- Checkout: `subs/oriz-tools/subs/oriz-tools-media-img` inside `oriz-site`.
- This repository owns its local source, commands, architecture, decisions, and review lessons. Family policy and routing belong to the [ORIZ umbrella](../../../../../okf/index.md).
- This checkout has no checked-out child repositories declared in its root `.gitmodules`.
- Parent bundle: [oriz-tools](../../../okf/index.md).

## Commands

Commands below are taken from the checked-out package manifests. Run them in the listed directory; deploy and publishing commands are not implied by a build.

### `site`

Source: [site/package.json](../site/package.json).

`pnpm install` installs this package.

| Command | Script |
| --- | --- |
| `pnpm run dev` | `astro dev` |
| `pnpm run build` | `astro build` |
| `pnpm run icons` | `node scripts/gen-icons.mjs` |
| `pnpm run preview` | `astro preview` |
| `pnpm run test` | `vitest run` |
| `pnpm run test:watch` | `vitest` |
| `pnpm run deploy` | `astro build && wrangler pages deploy dist --project-name oriz-img --branch main --commit-dirty=true` |

## Local sources

- [README.md](../README.md)

Package scripts and `.gitmodules` describe this checkout. Older README names and URLs may describe a retired deployment; use the umbrella route table before deploying.
