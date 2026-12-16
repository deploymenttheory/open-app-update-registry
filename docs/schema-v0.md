# Schema v0

**Revised draft · 16 December 2026**

The public registry lets a consumer obtain a specific macOS or Windows artifact and verify its bytes. A gated release provides a digest for independent comparison after authorised acquisition. Installation, deployment policy, vulnerability assessment and public binary caching are outside v0.

The [Draft 2020-12 schema](v0/registry.schema.json) defines the wire format. The rules below define how records relate to one another over time. The [conformance guide](v0/conformance.md) includes offline examples and expected collector and client behaviour. These describe a protocol, not a deployed service.

## Decisions

| Decision | Choice |
| --- | --- |
| Scope | A consumer can obtain a specific version of an app from its download URL and verify it. What happens after is out of scope. A past version that the vendor no longer serves is flagged, and caching is left to private instances. No install or uninstall commands |
| Schema name | `appupdateregistry/v0` |
| Product boundary | Require positive evidence that the products correspond. On each shared platform they must share an installed identity. Distinct identities on any shared platform mean separate products. Declare overlaps reciprocally |
| Product ID | Stable lowercase `vendor/product` using the original brand, never reused. Retain it across renames and acquisitions. Use `moved_to` only to correct or merge IDs |
| Suites | A suite is a product of type `suite`. Its member apps are also products where they have their own installers |
| Kind | A closed enum of seven values. Adding a kind needs a schema version bump |
| Immutability | Release revisions, Evidence and Notices are immutable. Recheck freshness lives in a freshness file bound by the signed Index. Latest is derived |
| Corrections | Append a complete revision with a reason, timestamp and predecessor digest. Use the highest valid contiguous revision |
| Evidence subject | SHA-256 identifies bytes. Join each check by digest, check name and its typed context |
| Provenance | Record every source consulted for the artifact in that revision. Preserve competing assertions. Only associate a file with a release when the version binding rules below hold. For a rolling locator the file states the version, not the feed |
| Platform version drift | A release is keyed by product, channel and version. It lists artifacts only for the platforms that shipped that version |
| Unsigned software | Acceptable when a checksum file the vendor publishes matches. The manifest names that file. The view always flags it as unsigned |
| Flags | The view carries the newest result of each check and a closed list of flags. There is no summary level or score. Flags include `unsigned` and `rolling_url` |
| Self-updating apps | Optional platform fact. Omission means unknown or dependent on distribution |
| Download hosts | One download allow-list per platform. Review feed origins separately and enforce destination checks on every redirect |
| Icons | Reference contributed or vendor files by path and digest. Require permission to redistribute them |
| Strictness | Closed document shapes. Namespaced `ext` at the root of each kind. Do not use extensions to override defined fields |
| Advisories | None. The registry does not track CVEs or any other vulnerability data. A product's CPE names stay in the manifest as identifiers, so others can join vulnerability data to it |
| Storage | Write immutable records in their issue year. Close each annual Git repository into an immutable archive. Rebuild current views across years |
| Source of truth | Draft 2020-12 JSON Schema defines document shape. Generate Go models from the schema. Convert reviewed YAML to canonical JSON |
| Evidence writes | Write immutable Evidence on first observation or change. Record unchanged rechecks against the canonical Evidence digest in the freshness file |
| Discovery | Each feed names a strategy, implemented in code, that fetches and parses. A CEL expression selects versions and URLs from the parsed result. Common strategies ship a built-in expression |
| Backfill | Baseline each target on first sight. A rolling target baselines at what its URL serves. Reconcile known releases independently of the new-version cursor |
| Derived sources | Record catalogue-only discovery per artifact. Fetch and hash public bytes even if discovery was indirect |
| Gated vendors | Authorised, publishable contributions only. Record the digest and portal route without exposing a URL or claiming a registry download |
| Cadence | An operational setting in the collector, not in the manifest. A feed may state a minimum interval |
| Reputation check | Optional hash-only provider under appropriate usage and publication rights. Look up published digests only. No file upload, registry scan or aggregate verdict |
| Facts, not policy | State vendor facts. Hold conflicting artifacts for review. Consumers decide whether evidence satisfies their own requirements |
| Notarisation | Record the assessment from Apple tools on a macOS runner. Compare it with the manifest where the manifest states `notarized: true`. Recheck at 1, 7 and 30 days. Record ticket stapling separately |
| Views | A ProductView summarises versions and latest artifacts. A ReleaseView contains the current revision and scoped checks. The ProductView carries the digest of each ReleaseView. Neither includes discovery rules |
| Latest | Highest non-withdrawn version per channel, platform, architecture and artifact ID. Resolve ties explicitly. An opaque channel uses the vendor's own current marker and says so. Availability is independent |
| Expression functions | Standard CEL and five pinned extension libraries. Pin and test the module and the entire execution profile. No custom functions |
| Discovery failures | A malformed candidate or evaluation error aborts that feed transaction without advancing its cursor. Independent feeds can proceed |
| Signing and logging | Sigstore public service, keyless GitHub Actions identity. Sign complete records and a sequenced, expiring Index that binds every ProductView and the freshness file. Each ProductView binds its ReleaseViews. No registry-specific TUF repository |

## Document kinds

`kind` is a closed enum with seven values. Dispatch by the values of `schema` and `kind` anywhere in the root object. Human-written YAML may put them first. Canonical JSON sorts property names.

| Kind | Written by | Changes after publication | Path |
| --- | --- | --- | --- |
| Product | People, by pull request | Yes, under review | `products/<vendor>/<product>.yaml` |
| Release | Collector | Never. A correction is a new revision | `records/<year>/releases/<vendor>/<product>/<channel>/<version-segment>/r<n>.json` |
| Evidence | Inspector and lookups | Never | `records/<year>/evidence/<sha256>/<check>-<statement-sha256>.json` |
| Notice | Collector or people | Never. New notices are added | `records/<year>/notices/<vendor>/<product>/<notice-sha256>.json` |
| ProductView | Build step | Regenerated | `v0/<vendor>/<product>.json` |
| ReleaseView | Build step | Regenerated | `v0/<vendor>/<product>/<channel>/<version-segment>.json` |
| Index | Build step | Regenerated | `v0/index.json` |

These are logical paths. Resolve records relative to the listed year’s directory and views relative to the verified Index’s `base_url`. The public entry point is `v0/index.json` with a detached bundle. The freshness file is `freshness.json` under the same `base_url`. Like an inventory, it is a canonical JSON file and not a document kind.

### Storage and resolution

- Use the UTC year of `revision.at`, `checked_at` or `issued_at` for Release, Evidence or Notice. A new revision in January keeps the release’s original `first_seen` even when revision 1 is archived. Never edit a closed year.
- Use one records repository per year and a long-lived products repository. At closure, copy records and their detached bundles to blob storage, verify the inventory and make the repository read-only. Keep each annual path stable within its year.
- The signed Index lists `current` and `archives`, one entry per year. Each `base_url` addresses an immutable snapshot of the directory under `records/<year>/`. Its `tree_digest` is SHA-256 of canonical
  `inventory.json` at that URL. The inventory is an array of unique `{path, sha256}` pairs sorted by relative path, covering all records and bundles, excluding itself. Hash exact stored bytes. Retain referenced
  snapshots and Git commits.
- Retain the reviewed Product at `products_commit` and the canonical bytes of every historic manifest by digest under `manifests/<sha256>.json` in the record inventory. Each artifact references the manifest used at collection. New Product facts do not change past observations.
- Resolve revisions, evidence and notices across all years. Only raw records age into archives. Current ProductViews and ReleaseViews for all years remain addressable in the current publication. A withdrawal, correction or recheck can change a view without modifying archived data.

### Version paths

Preserve the raw vendor version in every document. For the path segment, use the raw value if it matches `^[0-9]+([.][0-9]+)*$`. Otherwise use `~` followed by unpadded base64url of its exact UTF-8 bytes. For example, `1.0.0` stays `1.0.0` and `v1` becomes `~djE`. Never normalise or case-fold these keys. Use case-sensitive storage. This encoding is for paths only, never for sorting.

## Product manifest

The product manifest is the only hand-written document. It states facts: what the product is, how it is recognised on a machine, who signs it and where the vendor distributes it. Values below are illustrative. Example digests and source references are synthetic.

```yaml
schema: appupdateregistry/v0
kind: Product
id: google/chrome
type: app                      # app | suite
name: Google Chrome
vendor:
  name: Google LLC
  homepage: https://www.google.com
homepage: https://www.google.com/chrome/
summary: Web browser
categories: [browser]
access: public                 # public | login | licensed
lifecycle: active              # active | discontinued | moved

icons:
  - path: icons/google/chrome/512.png
    format: png                # png | svg
    size: 512
    sha256: 5d0e0000000000000000000000000000000000000000000000000000000000a9
    origin: contributed        # contributed | vendor

platforms:
  macos:
    self_updates: true
    identity:
      bundle_ids: [com.google.Chrome]
      pkg_ids: [com.google.Chrome]
    signing:
      method: developer_id     # developer_id | none
      team_ids: [EQHXZ8M8AV]
      notarized: true
    download_hosts: [dl.google.com]
  windows:
    self_updates: true
    identity:
      arp:                     # uninstall entries in Add/Remove Programs
        - name: Google Chrome
          publisher: Google LLC
    signing:
      method: authenticode     # authenticode | none
      signers:
        - subject_o: Google LLC
    download_hosts: [dl.google.com]

external:
  winget: [Google.Chrome]
  cask: [google-chrome]
  chocolatey: [googlechrome]
  cpe:
    - vendor: google
      product: chrome

channels:
  - id: stable
    track: stable              # stable | beta | dev | lts
    version_scheme: dotted     # semver | dotted | calver | opaque
    feeds:
      - id: chrome-macos
        platform: macos
        discover:
          strategy: json
          url: https://versionhistory.googleapis.com/v1/chrome/platforms/mac/channels/stable/versions
          select: 'doc.versions.map(v, {"version": v.version})'
        artifacts:
          - id: pkg
            arch: universal
            type: pkg
            scope: machine
            url: https://dl.google.com/dl/chrome/mac/universal/stable/gcem/GoogleChrome.pkg
            url_kind: rolling
      - id: chrome-windows
        platform: windows
        discover:
          strategy: json
          url: https://versionhistory.googleapis.com/v1/chrome/platforms/win64/channels/stable/versions
          select: 'doc.versions.map(v, {"version": v.version})'
        artifacts:
          - id: msi-x64
            arch: x64
            type: msi
            installer: wix
            scope: machine
            url: https://dl.google.com/dl/chrome/install/googlechromestandaloneenterprise64.msi
            url_kind: rolling
            version_from:      # the MSI's own version field does not hold the Chrome version
              field: msi.comments
              pattern: '^([0-9]+(?:[.][0-9]+){3})'
```

A suite lists its members. A member is a product in its own right only where it has its own installer. Below, Word could carry a macOS block for its standalone installer and no Windows block, because on Windows it ships only inside the suite.

```yaml
id: microsoft/microsoft-365
type: suite
members:
  - microsoft/word
  - microsoft/excel
  - microsoft/powerpoint
  - microsoft/outlook
```

Unsigned software declares it and names the checksum file the vendor publishes. This product is synthetic.

```yaml
id: example/unsigned
platforms:
  windows:
    self_updates: false
    identity:
      arp:
        - name: Unsigned*       # the display name includes the version
          publisher: Example
    signing:
      method: none
    vendor_checksum:
      source: github_release
      repo: example/unsigned
      asset: SHA256SUMS         # the checksum file the vendor uploads to each release
      algorithm: sha256
    download_hosts: [github.com]
```

Two products that share an identity on one platform each declare the overlap. Firefox and Firefox ESR share a bundle ID on macOS and differ on Windows, so they are separate products.

```yaml
id: mozilla/firefox-esr
platforms:
  macos:
    identity:
      bundle_ids: [org.mozilla.firefox]
      overlaps:
        - product: mozilla/firefox
          hint: The update channel preference reads esr
  windows:
    identity:
      arp:
        - name: Mozilla Firefox ESR*
          publisher: Mozilla
```

Rules:

- **`id` never changes.** `name` and `vendor.name` may. An acquisition changes the vendor name, not the ID. The vendor slug is the brand, not the legal entity, and the product slug drops the vendor prefix. A separate product in the same family takes a suffix, as in `mozilla/firefox-esr`.
- **A missing platform block means not offered there.** Live products need at least one platform. A moved product needs only the header, `id`, `lifecycle: moved` and `moved_to`. Preserve its old records and reject cycles or ID reuse.
- **Identity is per platform and independent.** A product can match several bundle IDs or uninstall entries on one platform. Two products may claim the same identity on a platform only if each declares the
  overlap, and validation rejects an undeclared one. The hint helps a reviewer. A shared ID alone leaves an automatic match ambiguous. On disjoint platforms require explicit evidence for grouping, such as a
  publisher cross-reference. ARP names use case-sensitive literals or `*` for a sequence of characters. Validate pattern overlaps as well as exact values. Channels are used only where identity is the same on
  every platform.
- **`identity` holds stable identifiers only.** Per-version values such as MSI product codes belong on the release.
- **The manifest states facts, not policy.** `signing` says how the vendor signs the product and with which identity. `notarized` says whether the vendor notarises it. `download_hosts` says where the vendor distributes it.
- **An artifact that contradicts a stated fact is held, not published.** Either the manifest is out of date or something is wrong, and a person decides which. A change of signing identity requires a reviewed Notice. The hold applies to a conflict with a declared fact or binding evidence. A secondary catalogue reporting a different version remains a recorded assertion.
- **Unsigned software is stated as such.** `method: none` is explicit, with a `vendor_checksum` block naming the checksum file the vendor publishes. That is the `asset` of a GitHub release, which may contain
  `{version}`, or a `url`. The entry inside the file is the artifact's served file name, recorded in the Evidence context. A digest that a hosting service computes for an asset is not a checksum file, so the
  block cannot point at one.
- **`version_from` says where a package states the product version when its standard version field does not.** `field` names an inspected package field as the pinned collector profile defines it. An optional
  `pattern` is a regular expression with one capture group. The collector applies it and records the result as `observed_version`. The package's own version stays in `installs`.
- **`self_updates` states whether the app updates itself.** Omit it if the fact varies or is unknown. The same absence rule applies to `notarized`. A declared signature describes the payload or installer under inspection. An unsigned archive may contain signed apps.
- **Icons are files in the registry, addressed by path and digest.** `origin` says whether a contributor or the vendor supplied it. An optional `platform` field marks a platform-specific icon. Require recorded distribution permission and safe rendering before serving contributed assets.
- **A suite's release lists everything its package contains.** Members without their own installer appear only as inspected contents. Link standalone products by their IDs. Never infer downloaded components from a bootstrapper.
- **`external` values are lists.** The mapping to other catalogues is one to many.
- **A feed pairs one discovery rule with the artifacts it yields.** Feeds are per platform because vendors publish per platform.
- **Discovery has its own section below.**

## Discovery

A feed names a strategy and, where needed, a CEL expression. The strategy fetches and parses, in code. The expression selects and reshapes what was fetched. The CEL profile has no network functions. Its output can still select a download, so the collector validates resolved URLs independently.

| Strategy | Fetches and parses | Expression |
| --- | --- | --- |
| `sparkle` | An appcast XML feed | Built in |
| `electron` | An Electron update file, such as `latest-mac.yml` | Built in |
| `github` | The releases of the repository named in `params.repo` | Built in |
| `derived` | The winget or Cask entry named in `params` | Built in |
| `json`, `yaml` | The URL, parsed by format | Required |
| `html` | The URL, as text plus its list of links | Required |
| `text` | The URL, as text | Required |
| `redirect` | Follows the URL and reports where it ends | Required |
| `manual` | Nothing. Releases arrive by pull request | None |

For `derived` set `params.catalogue` to `winget` or `cask` and `params.id` to its identifier. A built-in expression can be overridden by setting `select`. Adding a strategy is a code change. Handling an unusual feed with an existing strategy is only an expression.

| Variable | What the expression sees |
| --- | --- |
| `doc` | The parsed response. Plain text for `html` and `text` |
| `links` | For `html` only: each link's `href` and `text` |
| `final_url` | The URL after redirects |
| `headers` | Only response headers approved for disclosure |
| `params` | The manifest's `params` map |

The expression returns a list of candidates. Each has a `version`. It may add `released_at`, `notes_url`, `current: true` on the one candidate the vendor marks as its current version, and `artifacts`: a map
from an artifact's `id` to its `url` and, where the feed gives one, a `digest`. A digest is returned as the feed gives it, with its `algorithm`, its `encoding` (`hex` or `base64`) and its `value`. The collector converts it. The expression does not.

```yaml
# A JSON version API. The artifact URL is fixed, so only the version is selected.
discover:
  strategy: json
  url: https://versionhistory.googleapis.com/v1/chrome/platforms/mac/channels/stable/versions
  select: 'doc.versions.map(v, {"version": v.version})'

---
# A redirect that ends at a versioned file, such as .../App-4.2.1.dmg
discover:
  strategy: redirect
  url: https://example.com/download/latest/mac
  select: |
    [{
      "version": final_url.substring(final_url.lastIndexOf("-") + 1).replace(".dmg", ""),
      "artifacts": {"dmg": {"url": final_url}}
    }]

---
# A built-in expression. No select needed.
discover:
  strategy: github
  params:
    repo: example/unsigned
  min_interval: 6h
```

**Functions available to an expression**

Standard CEL is always on: operators, `in`, the ternary, `size`, `contains`, `startsWith`, `endsWith`, `matches`, type conversions, and the macros `has`, `all`, `exists`, `map` and `filter`. Five cel-go extension libraries are added.

| Library | Functions | Used for |
| --- | --- | --- |
| Strings | `split`, `substring`, `indexOf`, `lastIndexOf`, `replace`, `trim`, `lowerAscii`, `upperAscii`, `join`, `charAt`, `format`, `reverse` | Cutting a version out of a URL, tag or file name |
| Regex | `regex.extract`, `regex.extractAll`, `regex.replace` | Version patterns in page text and redirect URLs |
| Optional types | `optional`, `orValue`, optional field access, `first`, `last` | Required by the regex functions. Also for fields a feed sometimes omits |
| Lists | `distinct`, `flatten`, `reverse`, `slice`, `sort`, `sortBy`, `lists.range` | Feeds that nest or repeat entries |
| Bindings | `cel.bind` | Naming an intermediate value so a long expression stays readable |

Left off: Math, Sets, Encoders, two-variable comprehensions, Network, Protos and NativeTypes.

The functions listed above are illustrative. Use the [cel-go extensions](https://pkg.go.dev/cel.dev/cel-go/ext) and Optional types. Pin the exact module version, numeric feature versions, strategy and built-in
selector revisions, variable types, parser settings and resource limits in a reviewed collector profile. Record its immutable reference alongside the feed input in `sources[].ref`. Recompile and replay recorded
responses for every module or profile change. Never resolve “latest” at runtime.

### Discovery transaction

1. Scope an atomic run to `(product, channel, platform, feed_id)`. Keep feed IDs stable and unique within a channel. Separate feed origins approved for each strategy from the exact lowercase HTTPS download
   hosts for its platform. Apply outbound controls to every resolved URL, including redirects, CEL output and placeholders. No user info or credentials in public URLs. Redact sensitive headers before evaluation
   and fixture capture.
2. Bound fetch count, response bytes, CEL cost and candidate count. A strategy may handle declared pagination within those limits. Fail a truncated or incomplete response. A page leading to arbitrary new discovery work remains out of scope.
3. Type-check the whole result. A missing version, conflicting duplicate, unknown artifact ID, incomplete pagination, unresolved URL, unapproved destination or evaluation error aborts the feed transaction with a diagnostic. Commit neither records nor cursor for that feed. Unrelated feeds continue. An empty complete response preserves the cursor and records a diagnostic.
4. The ID in the candidate map addresses a declared template. Use exactly one public locator source, either a selected URL or the template with at most one `{version}` substitution. Reject conflicting values.
   Declare `url_kind` for the resolved address. Manual acquisition uses only `obtain: vendor_portal`. Choose a single distribution variant explicitly when source rows differ by locale. Never choose by response
   order.
5. Baseline new targets at the current candidate only. A rolling target baselines at the version its URL serves. Later discovery processes newer versions. Maintain a separate reconciliation pass for known
   releases, rolling URLs, late platforms, additional architectures, replaced bytes and source corrections. A candidate that cannot be bound yet is collector state. It is retried, never published, and closed
   when its source stops listing it or its locator serves another version. A newly configured feed cannot suppress work for other targets. No pre-baseline backfill.
6. A manual strategy performs no fetch. Verify permission to publish the contributor’s facts and digest. Retain the review reference. The registry makes no claim that it inspected private bytes.

### Binding a version to a file

The [Chrome version feed](https://developer.chrome.com/docs/web-platform/versionhistory/reference) reports versions and rollout information. A fixed enterprise MSI address can still serve another build. Fetch a rolling address once per target and observation, compute SHA-256 and establish the relationship to the candidate before publication.

| `version_binding.method` | Required evidence |
| --- | --- |
| `package_metadata` | Read a version from the file and record `observed_version`. Cite the inspected field, or the template's `version_from` mapping, in `ref`. Preserve a distinct wrapper build in `installs`. |
| `vendor_digest` | Match the computed bytes against an authoritative, version-specific checksum for that exact file and cite its source. |
| `versioned_reference` | A version-specific locator binds the source claim to this target. Record the reference. This is weaker than inspecting the file. Never use it for a rolling locator. |
| `contributor_claim` | Cite the authorised contribution. Only valid for a gated artifact. |

For a rolling download the file states the version. Require package metadata or a matching vendor digest, and file the bytes under the version they establish. The feed is a trigger and a source statement. If
the feed lists 101 and 102 but the retrieved package contains 100, record 100 if it is new and keep the feed’s claims as source statements on that artifact. Never attach 100’s digest to 101 or 102, and do not
queue them. A package whose version cannot be read, with no vendor digest, is not published. If the same target and version later yield different bytes, retain the previous pin, hold the candidate for review
and append a revision only after confirmation.

For an explicitly unsigned product require a vendor-published checksum match before admitting a public download. A hosting service’s computed asset digest alone does not establish that the vendor published a
checksum, so the manifest must name the checksum file. A product with none is outside v0. Mark catalogue-only discovery as `derived` per artifact even though the registry computes the file digest. A second catalogue citing the same underlying feed does not add independent confirmation.

## Release record

A release record states that a version exists, which artifacts carry it, what each artifact leaves on the endpoint, and what upstream sources claimed. It holds no verdicts. Values below are illustrative.

```json
{
  "schema": "appupdateregistry/v0",
  "kind": "Release",
  "product": "google/chrome",
  "channel": "stable",
  "version": "140.0.1000.50",
  "version_key": [140, 0, 1000, 50],
  "revision": {"number": 1, "at": "2026-12-10T18:04:11Z", "reason": "initial"},
  "first_seen": "2026-12-10T18:04:11Z",
  "released_at": "2026-12-10",
  "notes_url": "https://chromereleases.googleblog.com/",
  "artifacts": [
    {
      "id": "pkg",
      "platform": "macos",
      "arch": "universal",
      "type": "pkg",
      "scope": "machine",
      "min_os": "12.0",
      "url": "https://dl.google.com/dl/chrome/mac/universal/stable/gcem/GoogleChrome.pkg",
      "url_kind": "rolling",
      "size": 231456789,
      "digests": {"sha256": "25d7edfe2d2a52aeef024412b657ffaf3f5c7a8cc9f3df8a7d2e9e9e31cd7269"},
      "digest_origin": "computed",
      "installs": [
        {
          "kind": "app",
          "bundle_id": "com.google.Chrome",
          "short_version": "140.0.1000.50",
          "bundle_version": "1000.50",
          "path": "/Applications/Google Chrome.app"
        }
      ],
      "sources": [
        {
          "source": "feed",
          "ref": "https://versionhistory.googleapis.com/v1/chrome/platforms/mac/channels/stable/versions",
          "seen_at": "2026-12-10T18:04:11Z",
          "version": "140.0.1000.50"
        },
        {
          "source": "cask",
          "ref": "google-chrome@4c1d2e7",
          "seen_at": "2026-12-10T18:04:12Z",
          "version": "140.0.1000.50"
        }
      ],
      "first_seen": "2026-12-10T18:04:11Z",
      "feed_id": "chrome-macos",
      "product_manifest_sha256": "73767b18543fde0e210a7c49f0b1885170b56fa7b7deb290d87ad085ddea578a",
      "version_binding": {"method": "package_metadata", "ref": "installs[0].short_version", "observed_version": "140.0.1000.50"}
    },
    {
      "id": "msi-x64",
      "platform": "windows",
      "arch": "x64",
      "type": "msi",
      "installer": "wix",
      "scope": "machine",
      "url": "https://dl.google.com/dl/chrome/install/googlechromestandaloneenterprise64.msi",
      "url_kind": "rolling",
      "size": 128450560,
      "digests": {"sha256": "49e8ef71702ad1612c7b2d4f4dde495e177e747c1fa4ca0498d11b0701f47365"},
      "digest_origin": "computed",
      "installs": [
        {
          "kind": "arp",
          "name": "Google Chrome",
          "publisher": "Google LLC",
          "display_version": "68.24.5050",
          "product_code": "{00000000-0000-0000-0000-000000000000}"
        }
      ],
      "sources": [
        {
          "source": "feed",
          "ref": "https://versionhistory.googleapis.com/v1/chrome/platforms/win64/channels/stable/versions",
          "seen_at": "2026-12-10T18:04:11Z",
          "version": "140.0.1000.50"
        },
        {
          "source": "winget",
          "ref": "Google.Chrome@8be0f31",
          "seen_at": "2026-12-10T18:04:13Z",
          "version": "140.0.1000.50",
          "sha256": "49e8ef71702ad1612c7b2d4f4dde495e177e747c1fa4ca0498d11b0701f47365"
        }
      ],
      "first_seen": "2026-12-10T18:04:11Z",
      "feed_id": "chrome-windows",
      "product_manifest_sha256": "73767b18543fde0e210a7c49f0b1885170b56fa7b7deb290d87ad085ddea578a",
      "version_binding": {
        "method": "package_metadata",
        "ref": "version_from:msi.comments",
        "observed_version": "140.0.1000.50"
      }
    }
  ]
}
```

- Key a release by product, channel and unmodified vendor version. Only include the platforms that shipped this version. Use `first_seen` for the release and independently for each artifact’s bytes. Preserve the original release time across revisions. Use artifact-level release dates when platform dates differ.
- Each published artifact has a required ID unique within the release and platform. Retain the same ID for the same format, architecture, scope and distribution variant across versions. A changed variant gets another ID. Preserve the originating feed ID and the digest of the canonical Product used at collection.
- A revision replaces the complete record. Start at 1 with `initial`. Each later revision increments by one, cites the SHA-256 of its predecessor’s canonical record and uses a non-initial reason. Serialise competing writers and merge late arrivals without dropping earlier artifacts. Reject forks, gaps and changed keys. Correct a wrong key with a withdrawal and a distinct release.
- Exact pins include product, channel, raw version, revision, platform, artifact ID and SHA-256. Resolve the revision through the annual inventories even after replacement. A consumer requiring a specific digest must get those bytes or an unavailable result.
- `digests.sha256` is required. Public artifacts have `digest_origin: computed`, `url` and `url_kind`. Gated artifacts use `digest_origin: contributed` with `obtain: vendor_portal` and no public URL. Preserve upstream-only digest claims in source statements.
- Keep the original algorithm, encoding and value under `sources[].digest` when provided. The SHA-256 shorthand represents lowercase hex only. If present alongside the same algorithm they must agree. Record disagreements between sources separately. Verify a declared checksum against the corresponding algorithm over the same file.
- A source statement’s `version` can differ from the release version. That is a recorded claim and changes nothing else. A feed statement carries `current: true` when the feed marked that version as the
  vendor’s current one at `seen_at`.
- In the example the MSI’s own version differs from the Chrome version, so the template’s `version_from` supplies it. The MSI value shown is illustrative.
- `installs` describes static package contents. Leave it empty when inspection cannot establish them. A `role: bootstrapper` digest covers only the downloaded wrapper. The default role is `full`. Installation and any subsequent downloads are outside the claim.

| Revision reason | Meaning |
| --- | --- |
| `initial` | First publication |
| `collector_error` | The registry recorded something wrongly |
| `upstream_correction` | An upstream source corrected its own claim |
| `artifact_added` | The vendor published another artifact for the same version, such as a later arm64 build |
| `artifact_replaced` | The vendor reissued the same version with different bytes |
| `enrichment` | Fields such as `installs` were filled in after first publication |
| `schema_migration` | A new revision expresses a previous record under a newer schema |

### Ordering and latest

Use comparator revision 1. `version_key` is an optional numeric optimisation for dotted and calendar versions. Omit it if any component exceeds the interoperable JSON integer range. Reject inconsistent keys. Never infer precedence from first-seen time, file order, filename or a string comparison.

| Scheme | Precedence |
| --- | --- |
| `dotted` | One or more decimal components separated by dots. Compare integer magnitudes, ignoring leading zeroes and padding missing trailing components with zero. Thus `1.2` ties `1.2.0`. |
| `semver` | [SemVer 2.0.0](https://semver.org/spec/v2.0.0.html) including prerelease order. `rc.10` follows `rc.2`. Build metadata does not break ties. |
| `calver` | Either `YYYY.MM` or `YYYY.MM.DD` with valid calendar fields. Use one precision per channel and compare the numeric components in order. |
| `opaque` | Preserve exact labels. A reviewed feed must explicitly identify the current candidate for baseline and subsequent collection. Only reconcile a change to that marker or known versions. No computed latest. |

Fail malformed ordered versions. For each channel, platform, architecture and artifact ID, exclude withdrawn matches and take the unique highest precedence. If several distinct raw versions tie at the top, omit
that latest entry and retain all matches in history. Apply the same rule at baseline by holding the tied candidates as collector state. Never drop an unavailable release to select an older available one.
Order equal and opaque labels by ascending UTF-8 bytes for display only.

Each latest entry states its `basis`. In an ordered channel it is `computed`. In an opaque channel it is `vendor_stated`: for each platform, architecture and artifact ID take the feed source statement with
`current: true` and the greatest `seen_at`. The release that carries it is the latest entry. Omit the entry if that artifact is withdrawn or two releases share that time. Never fall back to an earlier marker.

### Notices

Use `withdrawn` for an entire product/channel/version or for one specific revision, platform, artifact ID and digest. A release withdrawal covers subsequent revisions of that version. An artifact withdrawal
continues to cover the same variant and bytes carried into later revisions. A different digest is a new candidate. Never propagate a withdrawal to a different product just because its bytes match.

A `reinstated` Notice cites an exact earlier withdrawal by its canonical SHA-256 and product. It cancels only that withdrawal. Reject unknown, repeated or cross-product cancellations. A `signer_transition`
names the platform and the previous and next Product digests. Require the originating review reference, issuer and effective issue time. Retain all historical evidence. The workflow attests to recording the
notice, while `issued_by` identifies the reviewer or collector.

## Evidence statement

Each Evidence document is one immutable observation about a SHA-256 and a typed `context`. Hash and sign the entire canonical document. There is no aggregate assurance score.

```json
{
  "schema": "appupdateregistry/v0",
  "kind": "Evidence",
  "subject": {"sha256": "25d7edfe2d2a52aeef024412b657ffaf3f5c7a8cc9f3df8a7d2e9e9e31cd7269"},
  "check": "signature",
  "result": "pass",
  "checked_at": "2026-12-10T18:06:40Z",
  "checker": {"name": "inspector", "version": "0.1.0", "runner": "macos/arm64", "os_build": "example-build"},
  "signature": {
    "format": "apple_pkg",
    "team_id": "EQHXZ8M8AV",
    "authority": [
      "Developer ID Installer: Google LLC (EQHXZ8M8AV)",
      "Developer ID Certification Authority",
      "Apple Root CA"
    ],
    "signed_at": "2026-12-09T22:15:03Z",
    "matches_manifest": true,
    "valid": true
  },
  "context": {
    "target": "container",
    "product_manifest_sha256": "73767b18543fde0e210a7c49f0b1885170b56fa7b7deb290d87ad085ddea578a"
  }
}
```

### Selecting evidence

Select independently for each `(subject.sha256, check, canonical context)`. Use the greatest `checked_at`, rejecting conflicting statements for the same instant and key. Only project the check for the
artifact’s applicable context. If more than one context could apply, require an explicit target selection in the reviewed collector profile or omit the ambiguous summary and report it. Retain all individual
statements for audit.

| Check | Context | Interpretation |
| --- | --- | --- |
| `signature` | Inspected target and Product digest | Record signature validity and manifest identity match separately. Both must hold to pass. Distinguish the outer installer and inner payload. A signer change starts a new context. |
| `notarization` | Target, Apple tool and Product digest | Use a macOS runner and record its OS build. Store the raw assessment. Where the manifest states `notarized: true`, add `matches_manifest` and use `pass` or `fail`. Otherwise use `recorded`. Keep [ticket stapling](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow) separate from system acceptance. |
| `vendor_checksum` | Source URL, named entry and algorithm | Compare like algorithms. Record the published digest in lowercase hex and whether it matches. |
| `availability` | Exact URL and any audience | A pass requires an actual byte match with `served_sha256` equal to the subject. A status code or unchanged header alone cannot refresh this assertion. No public availability pass for a portal-only file. |
| `hash_reputation` | Provider | Optional hash-only report under appropriate terms. No file upload, scan or verdict by the registry. Preserve provider values, including numeric zero. |

Use `pass` or `fail` for conclusive comparisons. Use `recorded` for a completed third-party report with nothing stated to compare it against. A notarisation statement from `stapler` is always `recorded`. For a failed availability comparison include a reason such as `digest_mismatch` or `confirmed_absent`. A
timeout, authorisation failure or rate limit is inconclusive. Use `error` with a reason and no observation. Use `skipped` with a reason for deliberately omitted checks. An unknown reputation digest uses
`skipped`, `unknown_digest` and `known: false`. Unknown and zero differ.

### Evidence writes and rechecks

Write a new statement when the result, observation, reason, checker or context changes. For an identical recheck, keep the old statement and record the new UTC time in the next generation’s freshness file, a map keyed by
the SHA-256 of the complete Evidence document. This is a build attestation of a recheck. It never changes the original `checked_at`. Carry forward previous confirmations while applicable. Reject unknown keys,
regressions, times before `checked_at` or after the build, and confirmations of superseded statements. A recheck may never promote an earlier result over a newer statement.

Construct the freshness file before computing views. The view’s `last_checked_at` map uses that time or the original `checked_at` per selected check. The signed Index binds the freshness file by digest. It binds the resulting views through the ProductViews. Archive the Index and bundle for every published generation so rebuilds can reproduce those times.

Recheck notarisation and any enabled, permitted reputation lookup at first sight and after 1, 7 and 30 days. These are dated observations. After the last scheduled check no continuous monitoring is implied. An availability probe follows an independent operator schedule. Share a full fetch across matching targets where the locator, audience and time agree.

### Reputation capacity

Configure reputation per deployment. Disable it by default. Require permission for both the use case and onward publication. Look up only digests the registry has published. Keep `not_configured`, `not_permitted` and
`unknown_digest` distinct from provider errors. For VirusTotal retain integer epoch seconds for `last_analysis_date`. The [public API conditions](https://docs.virustotal.com/reference/public-vs-premium-api)
include restrictions on commercial services and business workflows that contribute no files.

At 18 releases per product per year, three distinct files per release and four lookups per file, 200 products average about 118 requests per day. At 2,000 products the average rises to 1,184. The public limit of 500 daily and four per minute cannot support the latter workload. Account for bursts, retries and provider terms independently of schema validity.

### Flags

| Flag | Meaning on the selected artifact |
| --- | --- |
| `unsigned` | Its referenced manifest declares `method: none`. |
| `derived` | Discovery came only from another catalogue. |
| `rolling_url` | The locator can change the file it serves. |
| `unavailable` | The latest conclusive availability result for this locator confirms absence or different bytes. |
| `contributed_digest` | A contributor supplied the digest without a registry download. |
| `check_failed` | A previously passing comparison now conclusively fails in the same context. |
| `withdrawn` | An applicable withdrawal remains in force. |

The view shows the newest attempt even when it is inconclusive. An error or skip cannot clear an earlier conclusive failure or renew an earlier pass. A later conclusive pass clears the corresponding failure flag. A first failure remains visible as `fail` without implying regression. A notarisation that Apple revokes is a pass that now fails, where the manifest states `notarized: true`.

### Volume

Under the same assumptions, four initial checks produce 43,200 statements per year for 200 products and 432,000 for 2,000 products, before changes and detached bundles. At roughly 1 KB per statement this is
about 43 MB or 432 MB of JSON. Individually signed bundles also add files. At larger scales use the same inventory layout with immutable blob storage. Freshness compaction reduces statement churn. It does not
reduce downloads, so budget for full byte checks separately.

## Views

Views are what a consumer reads. They join the stored documents and add no facts. There are two levels, so that asking for the latest version stays cheap and asking for a specific version is one predictable path.

| File | Holds | Answers |
| --- | --- | --- |
| ProductView | The product’s stated facts, latest entries per channel, platform, architecture and artifact ID, and one line per version with the path and digest of its ReleaseView | What is the latest? What versions exist? |
| ReleaseView | One release in full: every artifact with its sources, what it contains, and the newest statement of each check | Give me this exact version and everything known about it |

[Complete examples](v0/cases.json) include both views and their matching Index. The following excerpts show the latest entry for the Mac package and its selected signature check.

```json
{
  "platform": "macos",
  "arch": "universal",
  "artifact": "pkg",
  "version": "140.0.1000.50",
  "revision": 1,
  "url": "https://dl.google.com/dl/chrome/mac/universal/stable/gcem/GoogleChrome.pkg",
  "sha256": "25d7edfe2d2a52aeef024412b657ffaf3f5c7a8cc9f3df8a7d2e9e9e31cd7269",
  "checks": {"signature": "pass", "availability": "pass", "notarization": "pass", "hash_reputation": "skipped"},
  "flags": ["rolling_url"],
  "basis": "computed",
  "release": "google/chrome/stable/140.0.1000.50.json"
}
```

```json
{
  "checks": {
    "signature": {
      "schema": "appupdateregistry/v0",
      "kind": "Evidence",
      "subject": {"sha256": "25d7edfe2d2a52aeef024412b657ffaf3f5c7a8cc9f3df8a7d2e9e9e31cd7269"},
      "check": "signature",
      "result": "pass",
      "checked_at": "2026-12-10T18:06:40Z",
      "checker": {"name": "inspector", "version": "0.1.0", "runner": "macos/arm64", "os_build": "example-build"},
      "signature": {
        "format": "apple_pkg",
        "team_id": "EQHXZ8M8AV",
        "authority": [
          "Developer ID Installer: Google LLC (EQHXZ8M8AV)",
          "Developer ID Certification Authority",
          "Apple Root CA"
        ],
        "signed_at": "2026-12-09T22:15:03Z",
        "matches_manifest": true,
        "valid": true
      },
      "context": {
        "target": "container",
        "product_manifest_sha256": "73767b18543fde0e210a7c49f0b1885170b56fa7b7deb290d87ad085ddea578a"
      }
    }
  },
  "last_checked_at": {"signature": "2026-12-14T03:10:02Z"},
  "flags": ["rolling_url"]
}
```

- Copy Product facts without feed definitions. Keep `version_scheme` and `comparator_revision` on ChannelView. Retain every version, including unavailable and withdrawn ones. A version line’s flags are a union across artifacts. Always inspect the selected artifact before relying on a flag.
- The latest entry carries a required SHA-256, revision, artifact ID, summaries, `basis` and exactly one acquisition route. Resolve `release` against the verified Index’s `base_url`. Never resolve it against the ProductView filename. For example, `google/chrome/stable/140.0.1000.50.json` is a complete relative key.
- Each version line carries the path and SHA-256 of its ReleaseView. A latest entry’s `release` equals the path on one version line. The Index lists ProductViews only, so its size follows the number of
  products and not the number of releases or rechecks.
- ReleaseView contains the highest valid revision plus applicable notices, full latest Evidence per check, matching last-check times and flags per artifact. Keep historical revisions independently accessible. A current view can change when a recheck or notice arrives, even when its release was archived.
- Rebuild from the same Product commit, record inventories, compiler profile, retained freshness file and build time. Sort keys by canonical JSON rules. Sort views by path and archives by year. Sort generated
  artifact lists by platform, architecture and ID, flags by name, notices by issue time then digest, and versions by the ordering rules above. Preserve arrays inside signed source records.

## Signing and logging

Use Sigstore’s public service and keyless GitHub Actions identity. A signature means that the workflow recorded the supplied data. No application safety verdict follows. If signing or logging is unavailable, retain pending work and leave the previous publication intact.

| Subject | Coverage |
| --- | --- |
| Release, Evidence, Notice | Sign each full canonical document on issue. No field is excluded. Retain its `<file>.sigstore.json` bundle. |
| Product | Review in Git. Bind the Product commit and archived canonical manifest digests through the signed inventory references. |
| ProductView, ReleaseView | The signed Index binds the canonical SHA-256 of every ProductView in the generation. Each ProductView binds the SHA-256 of its ReleaseViews. |
| Index | Sign the whole canonical Index with its sequence, build and expiry times, ProductView paths and digests, the freshness file digest, Product commit and record inventories. |

### Publication protocol

1. Rebuild from pinned inputs. Allocate an increasing `sequence` per registry. Never reuse one for different canonical Index bytes. Reject duplicate paths, yearly inventory entries or inconsistent references.
2. Stage immutable snapshots of the inventories, records, bundles, views and freshness file. Publish the immutable Index and verification bundle under the generation directory after all referenced files are available. Expose
   this generation via `v0/index.json` and `v0/index.json.sigstore.json` only when complete. Prefer an atomic pointer switch. On a mismatched pair retry from the entry point. Never proceed with an unverified
   Index.
3. Keep the generation directory at `base_url` immutable. Its view paths are relative, never absolute. Readers use a single verified generation throughout a resolution. Never combine a new Index with unverified files from a previous publication.
4. Retain old generations for audit. A withdrawal generates a new sequence. An expired snapshot can describe history but cannot authorise a current selection.

### Client verification

1. Bootstrap an approved registry identity independently. Pin the expected workflow certificate identity including repository, workflow path and ref, and the OIDC issuer. Verify the [Sigstore
   bundle](https://docs.sigstore.dev/cosign/verifying/verify/) including certificate chain, signing time and transparency log proof against trusted material. Provision and refresh that material separately for
   offline clients. The registry does not publish a separate TUF repository. [Cosign’s own trust bootstrap](https://docs.sigstore.dev/cosign/system_config/custom_components/) can use TUF.
2. Validate the signed Index and require `generated_at <= now < expires_at` against a trustworthy clock. Check the last accepted sequence and digest stored for this registry. Reject a lower sequence or a changed digest at the same sequence. Persist acceptance atomically. First use cannot establish whether a newer unexpired publication exists without an independent checkpoint.
3. Resolve the ProductView path in the verified Index and verify its digest, schema and identity. For a release, take the path and digest from that ProductView’s version line and verify the ReleaseView and its
   revision against them. Knowing a path permits a direct fetch. Verification still needs the signed Index and the ProductView. Fetch the freshness file only to audit recheck times, and verify it against the
   Index. If a generation is unavailable, restart with a complete verified generation.
4. Inspect the selected artifact’s flags, scoped checks and evidence dates. For a pinned older revision, consult the current notices, locate the record through its signed inventory reference and verify its individual bundle. Never substitute another revision, target or digest silently.
5. Download the requested public file or obtain it through the authorised portal. Compute SHA-256 locally and compare with the exact pinned digest. Stop on mismatch. Installation is outside the protocol.

## Go types

The following sketch illustrates decoding. The [JSON Schema](v0/registry.schema.json) is normative for shape. Generate implementation types from it and validate the full JSON first. Apply the [cross-record checks](v0/conformance.md) before accepting state. Pointers preserve optional zero values. Do not re-marshal a Go struct to reconstruct signed bytes.

```go
package schema

import "time"

const Version = "appupdateregistry/v0"

// ---- Enums ----

type Kind string

const (
    KindProduct     Kind = "Product"
    KindRelease     Kind = "Release"
    KindEvidence    Kind = "Evidence"
    KindNotice      Kind = "Notice"
    KindProductView Kind = "ProductView"
    KindReleaseView Kind = "ReleaseView"
    KindIndex       Kind = "Index"
)

type ProductType string

const (
    TypeApp   ProductType = "app"
    TypeSuite ProductType = "suite"
)

type RevisionReason string

const (
    ReasonInitial            RevisionReason = "initial"
    ReasonCollectorError     RevisionReason = "collector_error"
    ReasonUpstreamCorrection RevisionReason = "upstream_correction"
    ReasonArtifactAdded      RevisionReason = "artifact_added"
    ReasonArtifactReplaced   RevisionReason = "artifact_replaced"
    ReasonEnrichment         RevisionReason = "enrichment"
    ReasonSchemaMigration    RevisionReason = "schema_migration"
)

type Check string

const (
    CheckSignature      Check = "signature"
    CheckNotarization   Check = "notarization"
    CheckVendorChecksum Check = "vendor_checksum"
    CheckAvailability   Check = "availability"
    CheckHashReputation Check = "hash_reputation"
)

type Result string

const (
    ResultPass     Result = "pass"
    ResultFail     Result = "fail"
    ResultError    Result = "error"
    ResultSkipped  Result = "skipped"
    ResultRecorded Result = "recorded" // a third party's report, stored without judgement
)

type Flag string

const (
    FlagUnsigned          Flag = "unsigned"
    FlagDerived           Flag = "derived"
    FlagRollingURL        Flag = "rolling_url"
    FlagUnavailable       Flag = "unavailable"
    FlagContributedDigest Flag = "contributed_digest"
    FlagCheckFailed       Flag = "check_failed"
    FlagWithdrawn         Flag = "withdrawn"
)

type (
    ProductID string // "vendor/product"
    Platform  string // macos | windows
    Arch      string // x64 | arm64 | x86 | universal
    Digest    string // lowercase hex
)

// Header fields may occur anywhere in the object.
type Header struct {
    Schema string `json:"schema"` // always Version
    Kind   Kind   `json:"kind"`
}

// ---- Product (hand-written, states facts) ----

type Product struct {
    Header
    ID         ProductID      `json:"id"`
    Type       ProductType    `json:"type,omitempty"`
    Name       string         `json:"name,omitempty"`
    Vendor     *Vendor        `json:"vendor,omitempty"`
    Homepage   string         `json:"homepage,omitempty"`
    Summary    string         `json:"summary,omitempty"`
    Categories []string       `json:"categories,omitempty"`
    Aliases    []string       `json:"aliases,omitempty"`
    Access     string         `json:"access,omitempty"`    // public | login | licensed
    Lifecycle  string         `json:"lifecycle"` // active | discontinued | moved
    MovedTo    ProductID      `json:"moved_to,omitempty"`
    Members    []ProductID    `json:"members,omitempty"` // suites only
    Related    []Relation     `json:"related,omitempty"`
    Icons      []Icon         `json:"icons,omitempty"`
    Platforms  *Platforms     `json:"platforms,omitempty"`
    External   *External      `json:"external,omitempty"`
    Channels   []Channel      `json:"channels,omitempty"`
    Ext        map[string]any `json:"ext,omitempty"`
}

type Vendor struct {
    Name     string `json:"name"`
    Homepage string `json:"homepage,omitempty"`
}

type Relation struct {
    Product ProductID `json:"product"`
    Type    string    `json:"type"` // edition | successor
}

type Icon struct {
    Path     string   `json:"path"`
    Format   string   `json:"format"` // png | svg
    Size     int      `json:"size,omitempty"`
    SHA256   Digest   `json:"sha256"`
    Origin   string   `json:"origin"` // contributed | vendor
    Platform Platform `json:"platform,omitempty"`
}

type Platforms struct {
    MacOS   *MacOS   `json:"macos,omitempty"`
    Windows *Windows `json:"windows,omitempty"`
}

type MacOS struct {
    SelfUpdates    *bool           `json:"self_updates,omitempty"`
    Identity       MacIdentity     `json:"identity"`
    Signing        MacSigning      `json:"signing"`
    VendorChecksum *VendorChecksum `json:"vendor_checksum,omitempty"`
    DownloadHosts  []string        `json:"download_hosts"`
}

type MacIdentity struct {
    BundleIDs []string  `json:"bundle_ids"`
    PkgIDs    []string  `json:"pkg_ids,omitempty"`
    Overlaps  []Overlap `json:"overlaps,omitempty"`
}

// MacSigning states how the vendor signs the product on macOS.
type MacSigning struct {
    Method    string   `json:"method"` // developer_id | none
    TeamIDs   []string `json:"team_ids,omitempty"`
    Notarized *bool    `json:"notarized,omitempty"`
}

type Windows struct {
    SelfUpdates    *bool           `json:"self_updates,omitempty"`
    Identity       WinIdentity     `json:"identity"`
    Signing        WinSigning      `json:"signing"`
    VendorChecksum *VendorChecksum `json:"vendor_checksum,omitempty"`
    DownloadHosts  []string        `json:"download_hosts"`
}

type WinIdentity struct {
    ARP             []ARPMatch `json:"arp,omitempty"`
    UpgradeCodes    []string   `json:"upgrade_codes,omitempty"`
    MSIXFamilyNames []string   `json:"msix_family_names,omitempty"`
    Overlaps        []Overlap  `json:"overlaps,omitempty"`
}

// WinSigning states how the vendor signs the product on Windows.
type WinSigning struct {
    Method  string      `json:"method"` // authenticode | none
    Signers []WinSigner `json:"signers,omitempty"`
}

type WinSigner struct {
    SubjectO  string `json:"subject_o"`
    SubjectCN string `json:"subject_cn,omitempty"`
    IssuerCN  string `json:"issuer_cn,omitempty"`
}

// Overlap declares that another product claims the same identity on this platform.
type Overlap struct {
    Product ProductID `json:"product"`
    Hint    string    `json:"hint,omitempty"`
}

type ARPMatch struct {
    Name      string `json:"name"` // exact or glob
    Publisher string `json:"publisher,omitempty"`
}

// VendorChecksum says where the vendor publishes digests.
type VendorChecksum struct {
    Source    string `json:"source"` // github_release | url
    Repo      string `json:"repo,omitempty"`
    Asset     string `json:"asset,omitempty"` // github_release: the checksum file the vendor uploads
    URL       string `json:"url,omitempty"`
    Algorithm string `json:"algorithm"`
}

type External struct {
    Winget     []string `json:"winget,omitempty"`
    Cask       []string `json:"cask,omitempty"`
    Chocolatey []string `json:"chocolatey,omitempty"`
    Scoop      []string `json:"scoop,omitempty"`
    CPE        []CPE    `json:"cpe,omitempty"`
}

type CPE struct {
    Vendor   string `json:"vendor"`
    Product  string `json:"product"`
    TargetSW string `json:"target_sw,omitempty"`
}

type Channel struct {
    ID            string `json:"id"`
    Track         string `json:"track"`          // stable | beta | dev | lts
    VersionScheme string `json:"version_scheme"` // semver | dotted | calver | opaque
    Feeds         []Feed `json:"feeds"`
}

type Feed struct {
    Platform  Platform       `json:"platform"`
    Discover  Discover       `json:"discover"`
    Artifacts []ArtifactSpec `json:"artifacts"`
    ID        string         `json:"id"`
}

type Discover struct {
    Strategy    string            `json:"strategy"`
    URL         string            `json:"url,omitempty"`
    Params      map[string]string `json:"params,omitempty"` // strategy inputs, also visible to the expression
    Select      string            `json:"select,omitempty"` // CEL; overrides the strategy's built-in expression
    MinInterval string            `json:"min_interval,omitempty"`
}

// ArtifactSpec is shared by feed templates and release artifacts.
type ArtifactSpec struct {
    ID        string `json:"id"`        // key the expression uses to address this artifact
    Arch      Arch   `json:"arch"`
    Type      string `json:"type"`                // pkg | dmg | zip | msi | exe | msix
    Installer string `json:"installer,omitempty"` // wix | inno | nsis | burn | ...
    Payload   string `json:"payload,omitempty"`   // for dmg and zip: app | pkg
    Scope     string `json:"scope"`               // machine | user
    URL       string `json:"url,omitempty"`
    URLKind   string `json:"url_kind,omitempty"` // versioned | rolling
    Obtain    string `json:"obtain,omitempty"`   // vendor_portal, when there is no public URL
    Role      string `json:"role,omitempty"`

    VersionFrom *VersionFrom `json:"version_from,omitempty"` // feed templates only
}

// VersionFrom says where a package states the product version when its standard field does not.
type VersionFrom struct {
    Field   string `json:"field"`
    Pattern string `json:"pattern,omitempty"` // one capture group
}

// ---- Release (machine-written, each revision immutable) ----

type Release struct {
    Header
    Product    ProductID      `json:"product"`
    Channel    string         `json:"channel"`
    Version    string         `json:"version"`
    VersionKey []int64        `json:"version_key,omitempty"`
    Revision   Revision       `json:"revision"`
    FirstSeen  time.Time      `json:"first_seen"`
    ReleasedAt string         `json:"released_at,omitempty"` // date, when the vendor states one
    NotesURL   string         `json:"notes_url,omitempty"`
    Artifacts  []Artifact     `json:"artifacts"`
    Ext        map[string]any `json:"ext,omitempty"`
}

type Revision struct {
    Number         int            `json:"number"` // starts at 1
    At             time.Time      `json:"at"`
    Reason         RevisionReason `json:"reason"`
    Note           string         `json:"note,omitempty"`
    PreviousSHA256 Digest         `json:"previous_sha256,omitempty"`
}

type Artifact struct {
    Platform              Platform          `json:"platform"`
    ArtifactSpec
    MinOS                 string            `json:"min_os,omitempty"`
    Size                  int64             `json:"size,omitempty"`
    Digests               map[string]Digest `json:"digests"`       // sha256 required
    DigestOrigin          string            `json:"digest_origin"` // computed | contributed
    Installs              []Install         `json:"installs,omitempty"`      // read from the package, never guessed
    Sources               []SourceStatement `json:"sources"`
    FeedID                string            `json:"feed_id"`
    ProductManifestSHA256 Digest            `json:"product_manifest_sha256"`
    FirstSeen             time.Time         `json:"first_seen"`
    ReleasedAt            string            `json:"released_at,omitempty"`
    VersionBinding        VersionBinding    `json:"version_binding"`
}

// Install is one thing the package carries, read without running it.
type Install struct {
    Kind           string    `json:"kind"` // app | pkg_receipt | arp | msix

    // macOS
    BundleID       string    `json:"bundle_id,omitempty"`
    ShortVersion   string    `json:"short_version,omitempty"`
    BundleVersion  string    `json:"bundle_version,omitempty"`
    Path           string    `json:"path,omitempty"`

    // Windows
    Name           string    `json:"name,omitempty"`
    Publisher      string    `json:"publisher,omitempty"`
    DisplayVersion string    `json:"display_version,omitempty"`
    ProductCode    string    `json:"product_code,omitempty"`
    UpgradeCode    string    `json:"upgrade_code,omitempty"`
    Product        ProductID `json:"product,omitempty"`
    PkgID          string    `json:"pkg_id,omitempty"`
    PkgVersion     string    `json:"pkg_version,omitempty"`
    FamilyName     string    `json:"family_name,omitempty"`
    FullName       string    `json:"full_name,omitempty"`
    PackageVersion string    `json:"package_version,omitempty"`
}

// SourceStatement is what one consulted source stated, and when it was read.
type SourceStatement struct {
    Source  string        `json:"source"` // feed | winget | cask | scoop | chocolatey | vendor_page | contributor
    Ref     string        `json:"ref"`
    SeenAt  time.Time     `json:"seen_at"`
    Version string        `json:"version,omitempty"`
    Current bool          `json:"current,omitempty"` // the feed marked this version as the vendor's current one
    URL     string        `json:"url,omitempty"`
    SHA256  Digest        `json:"sha256,omitempty"`
    Digest  *SourceDigest `json:"digest,omitempty"`
}

type SourceDigest struct {
    Algorithm string `json:"algorithm"`
    Encoding  string `json:"encoding"`
    Value     string `json:"value"`
}

type VersionBinding struct {
    Method          string `json:"method"`
    Ref             string `json:"ref"`
    ObservedVersion string `json:"observed_version,omitempty"`
}

// ---- Evidence (machine-written) ----

type Evidence struct {
    Header
    Subject        Subject            `json:"subject"`
    Check          Check              `json:"check"`
    Result         Result             `json:"result"`
    CheckedAt      time.Time          `json:"checked_at"`

    Context        CheckContext       `json:"context"`
    Reason         string             `json:"reason,omitempty"`

    Checker        Checker            `json:"checker"`

    // A completed check sets its matching observation. See result rules for errors and skips.
    Signature      *SignatureObs      `json:"signature,omitempty"`
    Notarization   *NotarizationObs   `json:"notarization,omitempty"`
    VendorChecksum *VendorChecksumObs `json:"vendor_checksum,omitempty"`
    Availability   *AvailabilityObs   `json:"availability,omitempty"`
    HashReputation *HashReputationObs `json:"hash_reputation,omitempty"`
    Ext            map[string]any     `json:"ext,omitempty"`
}

// The required subset depends on the check.
type CheckContext struct {
    Target                string `json:"target,omitempty"`
    ProductManifestSHA256 Digest `json:"product_manifest_sha256,omitempty"`
    URL                   string `json:"url,omitempty"`
    Audience              string `json:"audience,omitempty"`
    Tool                  string `json:"tool,omitempty"`
    Source                string `json:"source,omitempty"`
    Entry                 string `json:"entry,omitempty"`
    Algorithm             string `json:"algorithm,omitempty"`
    Provider              string `json:"provider,omitempty"`
}

type Subject struct {
    SHA256 Digest `json:"sha256"`
}

type Checker struct {
    Name    string `json:"name"`
    Version string `json:"version"`
    Runner  string `json:"runner"`
    OSBuild string `json:"os_build,omitempty"`
}

type SignatureObs struct {
    Format          string     `json:"format"` // apple_pkg | apple_code | authenticode | msix
    TeamID          string     `json:"team_id,omitempty"`
    SubjectO        string     `json:"subject_o,omitempty"`
    SubjectCN       string     `json:"subject_cn,omitempty"`
    Authority       []string   `json:"authority,omitempty"`
    SignedAt        *time.Time `json:"signed_at,omitempty"`
    MatchesManifest bool       `json:"matches_manifest"` // signer equals the one the manifest states
    Valid           bool       `json:"valid"`
    IssuerCN        string     `json:"issuer_cn,omitempty"`
}

// NotarizationObs holds Apple's own assessment, from Apple's tools on a macOS runner.
// The strings are Apple's, copied as given.
type NotarizationObs struct {
    Assessment string `json:"assessment"`
    Source     string `json:"source,omitempty"` // for example "Notarized Developer ID"
    Stapled    *bool  `json:"stapled,omitempty"`

    MatchesManifest *bool `json:"matches_manifest,omitempty"` // only where the manifest states notarized: true
}

type VendorChecksumObs struct {
    Published Digest `json:"published"`
    Matches   bool   `json:"matches"`
}

type AvailabilityObs struct {
    Status     int    `json:"status"`
    ServedHash Digest `json:"served_sha256,omitempty"`
}

// HashReputationObs holds what VirusTotal reports for the digest, under VirusTotal's own field names.
// The registry uploads nothing, scans nothing and adds no verdict.
type HashReputationObs struct {
    Known             bool           `json:"known"`    // false when VirusTotal has never seen the digest
    LastAnalysisStats map[string]int `json:"last_analysis_stats,omitempty"`
    LastAnalysisDate  *int64         `json:"last_analysis_date,omitempty"`
    Reputation        *int           `json:"reputation,omitempty"`
    Report            string         `json:"report,omitempty"` // link to the VirusTotal report
}

// ---- Notice (append-only) ----

type Notice struct {
    Header
    Type                   string         `json:"type"` // withdrawn | reinstated | signer_transition
    Product                ProductID      `json:"product"`
    Channel                string         `json:"channel,omitempty"`
    Version                string         `json:"version,omitempty"`
    SHA256                 Digest         `json:"sha256,omitempty"`
    Reason                 string         `json:"reason"`
    IssuedAt               time.Time      `json:"issued_at"`
    IssuedBy               string         `json:"issued_by"`
    Ext                    map[string]any `json:"ext,omitempty"`
    Ref                    string         `json:"ref"`
    Platform               Platform       `json:"platform,omitempty"`
    ArtifactID             string         `json:"artifact_id,omitempty"`
    Revision               int            `json:"revision,omitempty"`
    PreviousManifestSHA256 Digest         `json:"previous_manifest_sha256,omitempty"`
    NextManifestSHA256     Digest         `json:"next_manifest_sha256,omitempty"`
    WithdrawalSHA256       Digest         `json:"withdrawal_sha256,omitempty"`
}

// ---- Views (compiled; they add no facts) ----

// ProductView answers: what is the latest, and what versions exist?
type ProductView struct {
    Header
    GeneratedAt time.Time      `json:"generated_at"`
    Product     ProductFacts   `json:"product"`
    Channels    []ChannelView  `json:"channels"`
    Ext         map[string]any `json:"ext,omitempty"`
}

// ProductFacts is the manifest's stated facts, copied unchanged.
// It is Product without the header, channels and discovery rules.
type ProductFacts struct {
    ID         ProductID      `json:"id"`
    Type       ProductType    `json:"type,omitempty"`
    Name       string         `json:"name,omitempty"`
    Vendor     *Vendor        `json:"vendor,omitempty"`
    Homepage   string         `json:"homepage,omitempty"`
    Summary    string         `json:"summary,omitempty"`
    Categories []string       `json:"categories,omitempty"`
    Aliases    []string       `json:"aliases,omitempty"`
    Access     string         `json:"access,omitempty"`
    Lifecycle  string         `json:"lifecycle"`
    MovedTo    ProductID      `json:"moved_to,omitempty"`
    Members    []ProductID    `json:"members,omitempty"`
    Related    []Relation     `json:"related,omitempty"`
    Icons      []Icon         `json:"icons,omitempty"`
    Platforms  *Platforms     `json:"platforms,omitempty"`
    External   *External      `json:"external,omitempty"`
    Ext        map[string]any `json:"ext,omitempty"`
}

type ChannelView struct {
    ID                 string        `json:"id"`
    Track              string        `json:"track"`
    Latest             []LatestEntry `json:"latest"`
    Versions           []VersionLine `json:"versions"` // every release, highest first
    VersionScheme      string        `json:"version_scheme"`
    ComparatorRevision int           `json:"comparator_revision"`
}

// LatestEntry is the highest version in the channel that has not been withdrawn,
// for one platform, architecture and artifact.
type LatestEntry struct {
    Platform Platform         `json:"platform"`
    Arch     Arch             `json:"arch"`
    Artifact string           `json:"artifact"` // artifact id
    Version  string           `json:"version"`
    URL      string           `json:"url,omitempty"`
    SHA256   Digest           `json:"sha256"`
    Checks   map[Check]Result `json:"checks"` // newest result of each check
    Flags    []Flag           `json:"flags"`
    Release  string           `json:"release"` // path of the ReleaseView
    Basis    string           `json:"basis"`   // computed | vendor_stated
    Revision int              `json:"revision"`
    Obtain   string           `json:"obtain,omitempty"`
}

type VersionLine struct {
    Version   string     `json:"version"`
    FirstSeen time.Time  `json:"first_seen"`
    Platforms []Platform `json:"platforms"`
    Flags     []Flag     `json:"flags"`   // flags of its artifacts, taken together
    Release   string     `json:"release"` // path of the ReleaseView
    SHA256    Digest     `json:"sha256"`  // digest of the ReleaseView
}

// ReleaseView answers: give me this exact version and everything known about it.
// It is the highest revision of the release, with checks and flags added to each artifact.
type ReleaseView struct {
    Header
    GeneratedAt time.Time      `json:"generated_at"`
    Product     ProductID      `json:"product"`
    Channel     string         `json:"channel"`
    Version     string         `json:"version"`
    VersionKey  []int          `json:"version_key,omitempty"`
    Revision    Revision       `json:"revision"`
    FirstSeen   time.Time      `json:"first_seen"`
    ReleasedAt  string         `json:"released_at,omitempty"`
    NotesURL    string         `json:"notes_url,omitempty"`
    Artifacts   []ViewArtifact `json:"artifacts"`
    Notices     []Notice       `json:"notices"`
    Ext         map[string]any `json:"ext,omitempty"`
}

type ViewArtifact struct {
    Artifact
    Checks        map[Check]Evidence  `json:"checks"` // newest statement of each check, in full
    Flags         []Flag              `json:"flags"`
    LastCheckedAt map[Check]time.Time `json:"last_checked_at"`
}

// Archive locates a snapshot of one current or closed record year.
type Archive struct {
    Year       int    `json:"year"`
    BaseURL    string `json:"base_url"`
    TreeDigest Digest `json:"tree_digest"`
}

// Index is signed once per build. It binds every ProductView and the freshness file by digest.
// Each ProductView binds its ReleaseViews.
type Index struct {
    Header
    GeneratedAt    time.Time            `json:"generated_at"`
    ExpiresAt      time.Time            `json:"expires_at"` // consumers reject an Index past this time
    Views          []IndexEntry         `json:"views"` // ProductViews only
    Archives       []Archive            `json:"archives"`
    Ext            map[string]any       `json:"ext,omitempty"`
    Sequence       int64                `json:"sequence"`
    BaseURL        string               `json:"base_url"`
    ProductsCommit string               `json:"products_commit"`
    Current        Archive              `json:"current"`
    Freshness      IndexEntry           `json:"freshness"` // freshness.json, a map of Evidence digest to time
}

type IndexEntry struct {
    Path   string `json:"path"`
    SHA256 Digest `json:"sha256"`
}
```

## Conventions

- Use lowercase snake_case for fields. Follow the schema for enum spelling, including the seven case-sensitive kind names.
- Use RFC 3339 UTC instants with a trailing `Z` and ISO calendar dates. Validate formats as assertions. Keep Git commits, version labels, slugs and digests as strings.
- Vendor, product, channel, feed and artifact slugs match `^[a-z0-9][a-z0-9-]*$`. Store binary digests as lowercase hex. The original encoding of a source assertion belongs in its `digest` block.
- Allow only JSON-compatible YAML with string keys. Reject duplicate keys before mapping in both formats, ambiguous coercion, non-finite numbers and integers outside ±(2^53 − 1). Quote version-like strings and timestamps in YAML.
- Reject unknown fields. Put extensions under a root `ext` key using reverse-domain names. Preserve signed extension data. Never change core interpretation through an extension.
- Use [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785.html) for the complete JSON value before signing or hashing. Verify canonical bytes without relying on field order or a typed round trip. A bundle file and a downloaded artifact use the hash of their exact bytes.

## Left out of v0 on purpose

- Install and uninstall commands. Out of scope by decision.
- CVE and vulnerability tracking. Out of scope by decision. CPE names are kept in the manifest as identifiers only.
- Dependencies between products, such as runtimes.
- Locale-specific installers.
- Screenshots, pricing and licence terms.
- A generic XML discovery strategy. Sparkle appcasts have their own strategy. A generic one waits for a real feed that needs it.
- Multi-step discovery, where one page leads to another.
- Backfill of versions released before a product was first collected.
- Bundled components, such as the Electron version inside an app.
- Unsigned products whose vendor publishes no checksum file.
