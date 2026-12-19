# Open App Update Registry

Find the files associated with a macOS or Windows application release and inspect the evidence behind each SHA-256 digest.
The [v0 specification](docs/schema-v0.md) and [schema examples](docs/v0/cases.json) are available for review.
The sample data is synthetic. No production registry is published here.

## Check the schema examples

Use Node.js 22 or later and npm. From the repository root run

```sh
npm --prefix contract ci --ignore-scripts
npm --prefix contract test
```

The tests work offline once dependencies are installed. They accept 27 valid documents and reject 59 invalid mutations.
The [preview index](contract/preview/v0/index.json) pins the ProductView and freshness file by SHA-256.
Each version in the ProductView pins its ReleaseView. The example URLs and binary digests
are illustrative. Never use them to download or verify software.

Read [Validating registry data](docs/v0/validation.md) for the optional Python checks, or see the
[glossary](GLOSSARY.md) and [publication decision](docs/adr/0001-static-publication.md).
The registry records file metadata. It leaves installation and deployment to consumers.

## Preview the website

Use Node.js 22.23.4 or a later 22.x release and Python 3.12 or later. From the repository root run

```sh
npm --prefix web ci --ignore-scripts
python3 scripts/dev.py web
npm --prefix web run preview
```

The static build in `web/dist` uses the synthetic preview by default. Select another local snapshot with
`REGISTRY_SNAPSHOT=/absolute/path/to/snapshot npm --prefix web run build`. The directory must contain
`v0/index.json` and the corresponding generation under `v0/builds/`. The build reads files locally and
checks their schema, SHA-256 links, identities, timestamps and latest artifact summaries before rendering.
The unsigned preview does not authenticate the publisher or enforce expiry. Do not use it for deployment decisions.

### Read the static JSON API

Open [the example Index](contract/preview/v0/index.json) or request `v0/index.json` from the site root.
Under `v0/builds/{sequence}/`, read the freshness file and ProductViews listed in the Index.
Follow each ProductView version line to its ReleaseView under that same generation directory.
For the sample, one release is at `v0/builds/42/google/chrome/stable/140.0.1000.50.json`.
The static API serves the original bytes.
Open `api/` in the preview to follow the local links. Select a product name in the catalogue to see
its version history, then select a release to inspect each file and copy its SHA-256. The release
page shows the selected file’s sources, check times and flags. Portal-only records provide a digest
for independent comparison after authorised acquisition.
The browser uses a separate `search.json` for catalogue filtering.

For a project site, run `npm --prefix web run build -- --base /open-app-update-registry/`.
After the website checks, run `python3 scripts/dev.py browser` to install the pinned Chromium browser
and test both hosting paths against a temporary local server.

## Development

For the repository checks, use Go 1.27 or later and Python 3.12 or later.

```sh
python3 -m venv .venv
source .venv/bin/activate
make tools
make check
python3 scripts/dev.py contract
```

See [the documentation](docs/README.md), [contributing guide](CONTRIBUTING.md), [security policy](SECURITY.md) and [MIT licence](LICENSE).
