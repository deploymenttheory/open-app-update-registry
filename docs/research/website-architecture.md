# Website architecture

A static site fits the registry's read-only interface. [Homebrew Formulae](https://github.com/Homebrew/formulae.brew.sh#json-api)
builds its HTML from published JSON. The [endoflife.date generator](https://github.com/endoflife-date/endoflife.date/blob/master/_plugins/generate-api-v1.rb)
separates summary, product and release data. This means a reader can browse without retrieving every release.

## Proposed website

Use Astro to generate product and release pages. Derive a compact search file from ProductView fields.
Resolve release paths under the Index generation base, then link each release to its exact JSON.
Use [Astro's unprocessed files](https://docs.astro.build/en/basics/project-structure/#public)
for the validated resources. Exercise both root and [repository-prefixed paths](https://docs.astro.build/en/guides/deploy/github/).

## Retention

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
limits a published site to 1 GB and sets a soft bandwidth limit of 100 GB per month.
At 200 products and 18 releases each, 3,600 views at 4,970 bytes each take about 18 MB.
This estimate uses the sample ReleaseView and excludes records, bundles and archived generations.
Use Pages for preview-scale data. Plan separate immutable archive storage before retaining many generations.
