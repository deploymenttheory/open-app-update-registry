# Documentation

The Open App Update Registry records which files belong to a release and the checks performed on those files. Installation and deployment are outside its scope.

- [Schema v0](schema-v0.md) defines the seven document kinds, collector behaviour, evidence and publication rules.
- [JSON Schema](v0/registry.schema.json) validates the wire format for all seven kinds offline.
- [Conformance guide](v0/conformance.md) covers document validation, cross-record invariants and collector and consumer scenarios.
- [Example documents and invalid mutations](v0/cases.json) exercise the schema without fetching installers or contacting external services.
- [Markdown syntax guide](markdown-syntax-guide.md)

The [project README](../README.md) covers setup and everyday commands.
