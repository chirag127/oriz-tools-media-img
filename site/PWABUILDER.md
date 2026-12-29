# PWABuilder — package oriz Image for stores

Live URL: https://oriz.in/apps/images/
Android package id: `in.oriz.img`
Signing SHA-256: `0C:82:DB:11:57:7E:21:8D:62:1E:54:DF:3B:33:D1:29:6E:77:56:80:36:22:C1:99:36:DF:03:D3:6F:0D:30:36`

Digital Asset Links must be served at https://oriz.in/.well-known/assetlinks.json. The umbrella host owns this origin-level file; verify the package and fingerprint above before packaging.

## Steps

PWABuilder.com -> enter URL `https://oriz.in/apps/images/` -> Package For Stores -> Android (use existing signing key, package `in.oriz.img`) / Windows / iOS.

## Icons

`npm run icons` regenerates `public/icons/*` from the darkroom-lens signature mark. Maskable 512 keeps a 20% safe-zone.
