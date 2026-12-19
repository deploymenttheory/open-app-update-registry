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
