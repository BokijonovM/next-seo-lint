/** A page with several mistakes, loaded when the playground opens. */
export const EXAMPLE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <link rel="canonical" href="http://localhost:3000/products/speckled-mug" />
    <meta property="og:image" content="http://localhost:3000/og.png" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": "Speckled Mug"
      }
    </script>
  </head>
  <body>
    <main>
      <h1>Speckled Mug</h1>
      <p>A 300 ml stoneware mug with a matte glaze, thrown by hand.</p>
    </main>
  </body>
</html>
`;
