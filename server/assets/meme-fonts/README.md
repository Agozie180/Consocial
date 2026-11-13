# Meme export fonts

`data.ts` contains base64 encodings of the unmodified LiberationSans-Regular.ttf and LiberationSans-Bold.ttf distributed in pdfjs-dist 6.1.200. They are licensed under the SIL Open Font License in LICENSE. Liberation Sans is metrically compatible with Arial, the studio canvas font.

The server converts captions to SVG outlines with these fonts before rasterization. This avoids depending on fonts installed on the deployment host. Font data stays in the server bundle and is not loaded by the browser.
