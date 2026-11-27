# Kategora 20 Years

The published front end of [20.kategora.com](https://20.kategora.com/en), reproduced with permission confirmed by the user.

The original production JavaScript, CSS, fonts, images, English and Spanish pages, locale files, and content payloads are in `site/`. These include the original WebGL intro and scroll animations. Video, audio, subscription forms, and external links use the original services.

The checkout contains the published production bundle. The original editable Nuxt source repository and CMS are separate services.

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

The English page is at `/en/`. Spanish is at `/`.

`npm run build` creates `dist/` for a domain root. To deploy under the GitHub Pages project path, run the following command.

```sh
npm run build -- --base=/t024/
npm run preview -- --base=/t024/
```

The build adjusts the deployment path and serves copies of the original optimized images locally. It clears the credential field embedded in the published runtime configuration.
