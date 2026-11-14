# Meme export fonts

`data.ts` contains base64 encodings of the unmodified LiberationSans-Regular.ttf and LiberationSans-Bold.ttf distributed in pdfjs-dist 6.1.200. They are licensed under the SIL Open Font License in LICENSE. Liberation Sans is metrically compatible with Arial, the studio canvas font for caption and label text.

`anton.ts` contains a base64 encoding of the unmodified Anton-Regular.ttf from google/fonts (`ofl/anton`), licensed under the SIL Open Font License in LICENSE-ANTON. It renders the classic all-caps `impact` text style. The browser preview loads the same file from `public/fonts/Anton-Regular.ttf`.

The server converts captions to SVG outlines with these fonts before rasterization. This avoids depending on fonts installed on the deployment host. Font data stays in the server bundle and is not loaded by the browser.
