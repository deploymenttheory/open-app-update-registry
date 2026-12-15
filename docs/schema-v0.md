# Schema v0

Status: agreed draft, 15 December 2026.

Working draft of the registry schema, `appupdateregistry/v0`. The registry's job ends when a specific version of an app has been obtained from its download URL and verified. Installing it is a separate concern.

## Decisions

Thirty-four choices are agreed.

**Agreed**

| Decision | Choice |
| --- | --- |
| Scope | A consumer can obtain a specific version of an app from its download URL and verify it. What happens after is out of scope. A past version that the vendor no longer serves is flagged, and caching is left to private instances. No install or uninstall commands |
| Schema name | `appupdateregistry/v0` |
| Product boundary | One product spans macOS and Windows. Identity is recorded separately per platform. Two things are one product only if they share an installed identity on every platform where both exist. If they differ anywhere, they are separate products. A shared identity is declared as an overlap |
| Product ID | `vendor/product` lowercase slug, never reused. The vendor slug is the brand, not the legal entity. The product slug drops the vendor prefix. Separate products in one family take a suffix. A rename leaves a `moved_to` tombstone |
| Suites | A suite is a product of type `suite`. Its member apps are also products where they have their own installers |
| Kind | A closed enum of seven values. Adding a kind needs a schema version bump |
| Immutability | A published release revision never changes. Latest is computed. Withdrawals and evidence are separate statements. An evidence statement changes in one field only, its last-checked date |
| Corrections | A release carries a revision: number, when and why. Why is an enum of seven reasons. The view takes the highest revision |
| Evidence subject | Each check is its own statement about a SHA-256 digest |
| Provenance | Each artifact lists every source consulted and what it stated. The registry draws no conclusion from differences between them. Observed facts live in evidence. No per-field provenance |
| Platform version drift | A release is keyed by product, channel and version. It lists artifacts only for the platforms that shipped that version |
| Unsigned software | Acceptable when a vendor-published checksum matches. The view always flags it as unsigned |
| Flags | The view carries the newest result of each check and a closed list of flags. There is no summary level or score. Flags include `unsigned` and `rolling_url` |
| Self-updating apps | Each platform block carries a `self_updates` flag |
| Download hosts | One allow-list per platform |
| Icons | Part of the product manifest. Supplied by contributors and stored as files in the registry |
| Strictness | Unknown fields are rejected in every document. Extensions go under `ext` |
| Advisories | None. The registry does not track CVEs or any other vulnerability data. A product's CPE names stay in the manifest as identifiers, so others can join vulnerability data to it |
| Storage | Release and evidence records sit in git for the current year and move to blob storage when the year closes |
| Source of truth | JSON Schema 2020-12 is normative. Go types are generated. Manifests are written in YAML and stored canonically as JSON |
| Evidence writes | A statement is written when a check first runs on a digest, and again only when its result or observation changes. A re-check that finds nothing new only updates the last-checked date on the existing statement |
| Discovery | Each feed names a strategy, implemented in code, that fetches and parses. A CEL expression selects versions and URLs from the parsed result. Common strategies ship a built-in expression |
| Backfill | None. Collection starts with what is available at first sight and moves forward |
| Derived sources | A product may be discovered only through another catalogue. The registry still fetches and hashes the bytes. The view flags it as derived, so consumers can include or exclude it |
| Gated vendors | Releases are submitted by pull request from licensed contributors, with a digest and no URL |
| Cadence | An operational setting in the collector, not in the manifest. A feed may state a minimum interval |
| Reputation check | The artifact's SHA-256 is looked up on VirusTotal through its free community API. No file is uploaded and the registry runs no antivirus scan. The lookup runs at first sight and again at 1, 7 and 30 days, then stops. VirusTotal's own figures are recorded as given, and the registry adds no verdict of its own |
| Facts, not policy | The manifest states facts about a product: how it is signed and by whom, whether it is notarised, and where the vendor distributes it. It sets no trust policy. The registry never guesses a value |
| Notarisation | Apple's own answer is recorded as given, obtained with Apple's tools on a macOS runner. It is re-checked at 1, 7 and 30 days |
| Views | Two levels. A small product file holds the stated facts, the latest artifacts and one line per version. A file per release holds every artifact and the newest statement of each check in full. Views add no facts and leave out discovery rules |
| Latest | The highest version in a channel that has not been withdrawn, per platform, architecture and artifact. Every version stays listed, including withdrawn and unavailable ones |
| Expression functions | Standard CEL plus the cel-go Strings, Regex, Lists, Optional types and Bindings libraries. No custom functions. The set is fixed by the schema version. Each library starts on its latest feature version when v0 is frozen and is raised only by a reviewed change. The cel-go module itself is upgraded freely |
| Discovery failures | An evaluation error, or a candidate without a version, fails the whole run. Nothing is published and no candidate is dropped silently |
| Signing and logging | Sigstore's public service, unmodified. The registry holds no keys and runs no log. The signer is the collector's GitHub Actions workflow. Releases, evidence and notices are signed when written. Views are covered by one signed Index per build, which expires. Signatures sit beside documents as bundle files. The Update Framework is not adopted in v0 |

## Document kinds

`kind` is a closed enum with seven values. Every document opens with `schema` and `kind` and nothing else in its header, so a reader can dispatch on those two fields before parsing the rest.

| Kind | Written by | Changes after publication | Path |
| --- | --- | --- | --- |
| Product | People, by pull request | Yes, under review | `products/<vendor>/<product>.yaml` |
| Release | Collector | Never. A correction is a new revision | `records/<year>/releases/<vendor>/<product>/<channel>/<version>/r<n>.json` |
| Evidence | Inspector and lookups | Only `last_checked_at`. A new statement is added when a result changes | `records/<year>/evidence/<sha256>/<check>-<time>.json` |
| Notice | Collector or people | Never. New notices are added | `records/<year>/notices/<vendor>/<product>/<time>-<type>.json` |
| ProductView | Build step | Regenerated | `v0/<vendor>/<product>.json` |
| ReleaseView | Build step | Regenerated | `v0/<vendor>/<product>/<channel>/<version>.json` |
| Index | Build step | Regenerated | `v0/index.json` |

A release is filed under the year of its `first_seen`. Evidence and notices are filed under the year they were issued. A Notice records an event about a release or artifact: withdrawn, or signer transition approved.

ProductView and ReleaseView are compiled from the stored documents and add no facts. Their shape has its own section below.

**Storage tiers**

Records are partitioned by year so that a whole year moves as one unit.

- **Hot.** The current year's records live in git.
- **Archive.** A closed year is copied to blob storage under the same relative paths.
- **Resolution.** The Index lists each archived year with its base URL and a digest of its file list. A reader resolves the same path in either tier.
- **Trust.** Every record is signed and logged when written, so trust does not depend on the tier.

Removing files from a git tree does not shrink the repository, because history keeps them. Use one records repository per year, made read-only at year end. Products stay in their own long-lived repository.

## Product manifest

The product manifest is the only hand-written document. It states facts: what the product is, how it is recognised on a machine, who signs it and where the vendor distributes it. Values below are illustrative.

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
    sha256: 5d0e...a9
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
      - platform: macos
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
      - platform: windows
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

Unsigned software declares it and names where the vendor publishes checksums.

```yaml
id: 7-zip/7-zip
platforms:
  windows:
    self_updates: false
    identity:
      arp:
        - name: 7-Zip*          # the display name includes the version
          publisher: Igor Pavlov
    signing:
      method: none
    vendor_checksum:
      source: github_release
      repo: ip7z/7zip
      algorithm: sha256
    download_hosts: [7-zip.org, github.com]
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
- **A missing platform block means not offered there.** At least one is required.
- **Identity is per platform and independent.** A product can match several bundle IDs or uninstall entries on one platform. Two products may claim the same identity on a platform only if each declares the overlap, and validation rejects an undeclared one. The hint says how to tell them apart. Channels are used only where identity is the same on every platform.
- **`identity` holds stable identifiers only.** Per-version values such as MSI product codes belong on the release.
- **The manifest states facts, not policy.** `signing` says how the vendor signs the product and with which identity. `notarized` says whether the vendor notarises it. `download_hosts` says where the vendor distributes it.
- **An artifact that contradicts a stated fact is held, not published.** Either the manifest is out of date or something is wrong, and a person decides which. A change of signing identity produces a Notice.
- **Unsigned software is stated as such.** `method: none` is explicit, with a `vendor_checksum` block naming where the vendor publishes checksums.
- **`self_updates` says the app updates itself once installed.**
- **Icons are files in the registry, addressed by path and digest.** `origin` says whether a contributor or the vendor supplied it. An optional `platform` field marks a platform-specific icon.
- **A suite's release lists everything its package contains.** Member apps without their own installer appear only there.
- **`external` values are lists.** The mapping to other catalogues is one to many.
- **A feed pairs one discovery rule with the artifacts it yields.** Feeds are per platform because vendors publish per platform.
- **Discovery has its own section below.**

## Discovery

A feed names a strategy and, where needed, a CEL expression. The strategy fetches and parses, in code. The expression selects and reshapes what was fetched. CEL cannot make network calls, so the set of things a manifest can cause to be fetched stays closed while everything after the fetch is open to extension.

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

A built-in expression can be overridden by setting `select`. Adding a strategy is a code change. Handling an unusual feed with an existing strategy is only an expression.

| Variable | What the expression sees |
| --- | --- |
| `doc` | The parsed response. Plain text for `html` and `text` |
| `links` | For `html` only: each link's `href` and `text` |
| `final_url` | The URL after redirects |
| `headers` | The response headers |
| `params` | The manifest's `params` map |

The expression returns a list of candidates. Each has a `version`. It may add `released_at`, `notes_url`, and `artifacts`: a map from an artifact's `id` to its `url` and, where the feed gives one, a `digest`. A digest is returned as the feed gives it, with its `algorithm`, its `encoding` (`hex` or `base64`) and its `value`. The collector converts it. The expression does not.

```yaml
# A JSON version API. The artifact URL is fixed, so only the version is selected.
discover:
  strategy: json
  url: https://versionhistory.googleapis.com/v1/chrome/platforms/mac/channels/stable/versions
  select: 'doc.versions.map(v, {"version": v.version})'

# A redirect that ends at a versioned file, such as .../App-4.2.1.dmg
discover:
  strategy: redirect
  url: https://example.com/download/latest/mac
  select: |
    [{
      "version": final_url.substring(final_url.lastIndexOf("-") + 1).replace(".dmg", ""),
      "artifacts": {"dmg": {"url": final_url}}
    }]

# A built-in expression. No select needed.
discover:
  strategy: github
  params:
    repo: ip7z/7zip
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

The set is part of the schema version. `appupdateregistry/v0` means exactly these libraries, so a manifest behaves the same on every collector. Function names here are from the [cel-go extension documentation](https://pkg.go.dev/github.com/google/cel-go/ext).

Two version numbers are involved, and they are treated differently.

| Number | Rule |
| --- | --- |
| The cel-go module version | Always the latest. Upgrading it does not change what an expression means |
| Each library's feature version | Starts on the latest when v0 is frozen. It decides which functions exist and how they behave, so it is fixed until deliberately raised |

A feature version is raised by a reviewed change that re-runs every manifest's recorded test. If every expression still produces the same output, the change goes in. It never moves on its own.

Rules:

- **One placeholder in artifact URLs.** A template `url` may contain `{version}`. Anything more is computed in the expression and returned under `artifacts`.
- **The collector, not the expression, orders and filters.** It sorts candidates by the channel's `version_scheme` and rejects URLs outside `download_hosts`.
- **No backfill.** The first run records the newest candidate only. Later runs record anything newer.
- **No custom functions.** Any CEL implementation with the libraries above can run a manifest.
- **A failure fails the whole run.** An evaluation error, or a candidate without a version, publishes nothing. No candidate is dropped silently.
- **Bounded evaluation.** One fetch per feed, a capped response size, a cost limit on the expression, and linear-time regular expressions. The cost limit is set by measurement, not chosen in advance.
- **Expressions are tested in review.** CI compiles and type-checks each one, runs it against a recorded response stored beside the manifest, and shows the result on the pull request.
- **`derived` sets the `derived` flag** on every release it finds.
- **`manual` has no feed.** A licensed contributor submits the release by pull request, and it carries `contributed_digest`.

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
  "revision": {
    "number": 1,
    "at": "2026-12-10T18:04:11Z",
    "reason": "initial"
  },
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
      "digests": { "sha256": "9f2c...e1" },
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
          "ref": "versionhistory.googleapis.com",
          "seen_at": "2026-12-10T18:04:11Z",
          "version": "140.0.1000.50"
        },
        {
          "source": "cask",
          "ref": "google-chrome@4c1d2e7",
          "seen_at": "2026-12-10T18:04:12Z",
          "version": "140.0.1000.50"
        }
      ]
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
      "digests": { "sha256": "41ab...7c" },
      "digest_origin": "computed",
      "installs": [
        {
          "kind": "arp",
          "name": "Google Chrome",
          "publisher": "Google LLC",
          "display_version": "140.0.1000.50",
          "product_code": "{00000000-0000-0000-0000-000000000000}"
        }
      ],
      "sources": [
        {
          "source": "feed",
          "ref": "versionhistory.googleapis.com",
          "seen_at": "2026-12-10T18:04:11Z",
          "version": "140.0.1000.50"
        },
        {
          "source": "winget",
          "ref": "Google.Chrome@8be0f31",
          "seen_at": "2026-12-10T18:04:13Z",
          "version": "140.0.1000.50",
          "sha256": "41ab...7c"
        }
      ]
    }
  ]
}
```

Rules:

- **A published revision is never edited.** A correction is a complete new document with the next revision number. The view uses the highest.
- **`revision` says when and why.** `reason` is an enum. `note` is optional free text.
- **`version` is the vendor's string, untouched.** `version_key` is the sortable form, built using the channel's `version_scheme`.
- **`installs` is read from the package without running it.** It lists the identifiers and versions the package carries, such as bundle ID, bundle version and MSI product code. Where a format does not allow that, as with some EXE installers, it is left empty and never guessed.
- **`sources` lists every source consulted.** Each entry says what that source stated and when it was read. Where sources differ, each statement stands as recorded and the registry draws no conclusion.
- **The digest is the artifact's identity.** For a rolling URL, the URL is only where the bytes were found at `first_seen`.
- **`digest_origin` says who produced the digest**: `computed` by the registry, `contributed` by a licensed user, or `upstream` only.
- **A gated artifact has no `url`.** It sets `obtain: vendor_portal` and still records a digest.

| Revision reason | Meaning |
| --- | --- |
| `initial` | First publication |
| `collector_error` | The registry recorded something wrongly |
| `upstream_correction` | An upstream source corrected its own claim |
| `artifact_added` | The vendor published another artifact for the same version, such as a later arm64 build |
| `artifact_replaced` | The vendor reissued the same version with different bytes |
| `enrichment` | Fields such as `installs` were filled in after first publication |
| `schema_migration` | The document was rewritten for a new schema version |

A specific version stays obtainable only while its URL still serves the same bytes. Versioned URLs usually do. A rolling URL serves only the newest release, so an older release behind it keeps its digest but can no longer be fetched from the vendor. Feeds should record a versioned URL wherever the vendor offers one. The `availability` check tracks this over time.

## Evidence statement

An evidence statement is one check, on one digest, at one time. Each states a single fact. The registry does not combine them into a level or score. The view shows the newest result of each check and consumers filter on those.

```json
{
  "schema": "appupdateregistry/v0",
  "kind": "Evidence",
  "subject": { "sha256": "9f2c...e1" },
  "check": "signature",
  "result": "pass",
  "checked_at": "2026-12-10T18:06:40Z",
  "last_checked_at": "2026-12-14T03:10:02Z",
  "checker": { "name": "inspector", "version": "0.1.0", "runner": "linux/amd64" },
  "signature": {
    "format": "apple_pkg",
    "team_id": "EQHXZ8M8AV",
    "authority": [
      "Developer ID Installer: Google LLC (EQHXZ8M8AV)",
      "Developer ID Certification Authority",
      "Apple Root CA"
    ],
    "signed_at": "2026-12-09T22:15:03Z",
    "matches_manifest": true
  }
}
```

Results are `pass`, `fail`, `error`, `skipped` or `recorded`. `recorded` is for a check that stores what a third party reports without judging it. Each check has its own observation block, named after the check.

| Check | Question it answers |
| --- | --- |
| `signature` | Is the artifact validly signed, and is the signer the one the manifest states? |
| `notarization` | What does Apple say about this artifact? Apple's own assessment, obtained with Apple's tools on a macOS runner and recorded as given |
| `vendor_checksum` | Does the registry's digest equal the one the vendor publishes? |
| `availability` | Does the recorded URL still serve these exact bytes? |
| `hash_reputation` | What does VirusTotal report for this digest? Recorded under VirusTotal's own field names, with no verdict added. A lookup by hash only. The file is never uploaded or scanned |

The result of `hash_reputation` is `recorded` when VirusTotal knows the digest and `skipped` when it does not. The view passes VirusTotal's figures through, and consumers apply their own policy to them. The lookup uses VirusTotal's community API, which allows 500 requests a day at 4 a minute and may not be used in commercial products or services.

New releases are often unknown to VirusTotal for their first days, which is why the lookup repeats at 1, 7 and 30 days after first sight. After the 30-day lookup the digest is not checked again.

`notarization` is re-checked on the same 1, 7 and 30 day schedule, because Apple can revoke a notarisation after release.

Beside the check results, the view carries flags for facts that are not the outcome of a check.

| Flag | Meaning |
| --- | --- |
| `unsigned` | The product declares `method: none`. |
| `derived` | The release was discovered through another catalogue, not a vendor source |
| `rolling_url` | The artifact was found at a URL that does not name the version |
| `unavailable` | Newest `availability` check failed. The vendor no longer serves these bytes at the recorded URL |
| `contributed_digest` | The digest came from a contributor, not from bytes the registry fetched |
| `check_failed` | A check that once passed now fails |
| `withdrawn` | A Notice withdrew the release or artifact |

A newer failing statement for a check that once passed sets `check_failed`.

**When a statement is written**

A statement is written when a check first runs on a digest, and again only when its result or observation changes. A re-check with the same outcome writes no new statement. It updates `last_checked_at` on the existing one, in whichever storage tier that statement sits. The statement's signature covers every field except `last_checked_at`.

**Volume**

A statement is about 1 KB of JSON, so size is not the concern. File count is, and it depends on whether routine re-checks write a statement every time.

| Scenario | Statements per year | Size per year |
| --- | --- | --- |
| 200 products, written on first check and on change only | About 43,000 | About 43 MB |
| 2,000 products, same rule | About 430,000 | About 430 MB |
| 200 products, one check re-run daily on every artifact and written every time | About 2 million more | About 2 GB more |

Assumptions: three artifacts per release, 18 releases per product per year, four checks per artifact at collection.

The first row sits comfortably in git. The second is where a working tree gets slow and evidence should go straight to blob storage, which the shared path layout already allows. The third is avoided by the write rule, not by storage.

## Views

Views are what a consumer reads. They join the stored documents and add no facts. There are two levels, so that asking for the latest version stays cheap and asking for a specific version is one predictable path.

| File | Holds | Answers |
| --- | --- | --- |
| ProductView | The product's stated facts, the latest artifact per channel, platform and architecture, and one line per version | What is the latest? What versions exist? |
| ReleaseView | One release in full: every artifact with its sources, what it contains, and the newest statement of each check | Give me this exact version and everything known about it |

A ProductView, with the stated facts trimmed for space. Values are illustrative.

```json
{
  "schema": "appupdateregistry/v0",
  "kind": "ProductView",
  "generated_at": "2026-12-15T13:00:00Z",
  "product": {
    "id": "google/chrome",
    "type": "app",
    "name": "Google Chrome",
    "vendor": { "name": "Google LLC" },
    "access": "public",
    "lifecycle": "active"
  },
  "channels": [
    {
      "id": "stable",
      "track": "stable",
      "latest": [
        {
          "platform": "macos",
          "arch": "universal",
          "artifact": "pkg",
          "version": "140.0.1000.50",
          "url": "https://dl.google.com/dl/chrome/mac/universal/stable/gcem/GoogleChrome.pkg",
          "sha256": "9f2c...e1",
          "checks": {
            "signature": "pass",
            "notarization": "pass",
            "availability": "pass",
            "hash_reputation": "recorded"
          },
          "flags": ["rolling_url"],
          "release": "stable/140.0.1000.50.json"
        }
      ],
      "versions": [
        {
          "version": "140.0.1000.50",
          "first_seen": "2026-12-10T18:04:11Z",
          "platforms": ["macos", "windows"]
        },
        {
          "version": "140.0.1000.31",
          "first_seen": "2026-11-26T17:40:02Z",
          "platforms": ["macos", "windows"],
          "flags": ["rolling_url", "unavailable"]
        }
      ]
    }
  ]
}
```

A ReleaseView is the release record with two additions on each artifact: `checks` and `flags`. One artifact shown, other fields trimmed.

```json
{
  "schema": "appupdateregistry/v0",
  "kind": "ReleaseView",
  "generated_at": "2026-12-15T13:00:00Z",
  "product": "google/chrome",
  "channel": "stable",
  "version": "140.0.1000.50",
  "revision": { "number": 1, "at": "2026-12-10T18:04:11Z", "reason": "initial" },
  "artifacts": [
    {
      "id": "pkg",
      "platform": "macos",
      "arch": "universal",
      "type": "pkg",
      "url": "https://dl.google.com/dl/chrome/mac/universal/stable/gcem/GoogleChrome.pkg",
      "digests": { "sha256": "9f2c...e1" },
      "checks": {
        "signature": {
          "result": "pass",
          "checked_at": "2026-12-10T18:06:40Z",
          "last_checked_at": "2026-12-14T03:10:02Z",
          "signature": { "format": "apple_pkg", "team_id": "EQHXZ8M8AV", "matches_manifest": true }
        },
        "notarization": {
          "result": "pass",
          "checked_at": "2026-12-10T18:07:15Z",
          "last_checked_at": "2026-12-11T18:07:20Z",
          "notarization": { "tool": "spctl", "assessment": "accepted", "source": "Notarized Developer ID", "stapled": true }
        }
      },
      "flags": ["rolling_url"]
    }
  ],
  "notices": []
}
```

Rules:

- **A view adds no facts.** Every value comes from a stored document. A view can be deleted and rebuilt at any time.
- **Latest is the highest version in a channel that has not been withdrawn.** It is worked out per platform, architecture and artifact, using the channel's `version_scheme`. It is not the most recently seen.
- **Every version stays listed**, highest first, one line each. A version line's flags are those of its artifacts taken together.
- **Stated facts are copied from the manifest unchanged.** Discovery rules are left out.
- **The ProductView carries only each check's result.** The ReleaseView carries the newest statement of each check in full.
- **Paths are predictable.** A consumer who knows the product, channel and version can fetch the ReleaseView without reading anything else.
- **ReleaseViews follow the yearly storage tiers.** The ProductView always stays in the current tier.

## Signing and logging

The registry signs with Sigstore's public service, unmodified. It holds no keys and runs no log of its own. A signature means the registry recorded this. It says nothing about whether an app is safe.

| Document | Signed | When |
| --- | --- | --- |
| Release | Individually | When each revision is written |
| Evidence | Individually, over every field except `last_checked_at` | When written |
| Notice | Individually | When written |
| Index | Individually | Every build |
| ProductView, ReleaseView | Not individually. The Index lists each view file's digest | Covered every build |
| Product manifest | Not signed. Its record is the reviewed pull request. Its stated facts reach consumers through the views | Covered every build |

Rules:

- **The signer is a workflow, not a key.** Signing is keyless. The identity is the collector's GitHub Actions workflow, and consumers verify that a signature was made by that repository and workflow. There is no long-lived secret to store or steal.
- **Logging is part of signing.** Every signature is recorded in Sigstore's public log as it is made. Nothing separate is built or run.
- **A signature is a file beside the document**, in Sigstore's bundle format, named `<file>.sigstore.json`. Nothing is added to the schema. The bundle carries the proof of inclusion in the log, so verification works offline.
- **The signed bytes are the document in canonical form.** For Evidence, `last_checked_at` is removed before canonicalising, on signing and on verifying.
- **The Index expires.** It carries `generated_at` and `expires_at`. A consumer rejects an expired Index, which stops a mirror serving old data that is still validly signed.
- **Nothing is published unsigned.** If Sigstore cannot be reached, publication waits.

A consumer verifies in this order:

1. The Index signature, and that the signer is the registry's workflow.
2. That the Index has not expired.
3. That the view file's digest matches the one in the Index.
4. That the downloaded artifact's digest matches the one in the view.

Anyone auditing more deeply can verify each Release, Evidence and Notice against its own bundle.

## Go types

The types below are the precise form of the examples above. Go is used here because it is the quickest form to review. Under the source of truth decision, the JSON Schema is written from the agreed shape and these are then generated.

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

// Header opens every document. Nothing else belongs here.
type Header struct {
	Schema string `json:"schema"` // always Version
	Kind   Kind   `json:"kind"`
}

// ---- Product (hand-written, states facts) ----

type Product struct {
	Header
	ID         ProductID      `json:"id"`
	Type       ProductType    `json:"type"`
	Name       string         `json:"name"`
	Vendor     Vendor         `json:"vendor"`
	Homepage   string         `json:"homepage,omitempty"`
	Summary    string         `json:"summary,omitempty"`
	Categories []string       `json:"categories,omitempty"`
	Aliases    []string       `json:"aliases,omitempty"`
	Access     string         `json:"access"`    // public | login | licensed
	Lifecycle  string         `json:"lifecycle"` // active | discontinued | moved
	MovedTo    ProductID      `json:"moved_to,omitempty"`
	Members    []ProductID    `json:"members,omitempty"` // suites only
	Related    []Relation     `json:"related,omitempty"`
	Icons      []Icon         `json:"icons,omitempty"`
	Platforms  Platforms      `json:"platforms"`
	External   External       `json:"external,omitempty"`
	Channels   []Channel      `json:"channels"`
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
	SelfUpdates    bool            `json:"self_updates"`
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
	Notarized bool     `json:"notarized"`
}

type Windows struct {
	SelfUpdates    bool            `json:"self_updates"`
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
	ID        string `json:"id,omitempty"`        // key the expression uses to address this artifact
	Arch      Arch   `json:"arch"`
	Type      string `json:"type"`                // pkg | dmg | zip | msi | exe | msix
	Installer string `json:"installer,omitempty"` // wix | inno | nsis | burn | ...
	Payload   string `json:"payload,omitempty"`   // for dmg and zip: app | pkg
	Scope     string `json:"scope"`               // machine | user
	URL       string `json:"url,omitempty"`
	URLKind   string `json:"url_kind,omitempty"` // versioned | rolling
	Obtain    string `json:"obtain,omitempty"`   // vendor_portal, when there is no public URL
}

// ---- Release (machine-written, each revision immutable) ----

type Release struct {
	Header
	Product    ProductID  `json:"product"`
	Channel    string     `json:"channel"`
	Version    string     `json:"version"`
	VersionKey []int      `json:"version_key,omitempty"`
	Revision   Revision   `json:"revision"`
	FirstSeen  time.Time  `json:"first_seen"`
	ReleasedAt string     `json:"released_at,omitempty"` // date, when the vendor states one
	NotesURL   string     `json:"notes_url,omitempty"`
	Artifacts  []Artifact `json:"artifacts"`
}

type Revision struct {
	Number int            `json:"number"` // starts at 1
	At     time.Time      `json:"at"`
	Reason RevisionReason `json:"reason"`
	Note   string         `json:"note,omitempty"`
}

type Artifact struct {
	Platform Platform `json:"platform"`
	ArtifactSpec
	MinOS        string            `json:"min_os,omitempty"`
	Size         int64             `json:"size,omitempty"`
	Digests      map[string]Digest `json:"digests,omitempty"`       // sha256 required when present
	DigestOrigin string            `json:"digest_origin,omitempty"` // computed | contributed | upstream
	Installs     []Install         `json:"installs,omitempty"`      // read from the package, never guessed
	Sources      []SourceStatement `json:"sources,omitempty"`
}

// Install is one thing the package carries, read without running it.
type Install struct {
	Kind string `json:"kind"` // app | pkg_receipt | arp | msix

	// macOS
	BundleID      string `json:"bundle_id,omitempty"`
	ShortVersion  string `json:"short_version,omitempty"`
	BundleVersion string `json:"bundle_version,omitempty"`
	Path          string `json:"path,omitempty"`

	// Windows
	Name           string `json:"name,omitempty"`
	Publisher      string `json:"publisher,omitempty"`
	DisplayVersion string `json:"display_version,omitempty"`
	ProductCode    string `json:"product_code,omitempty"`
	UpgradeCode    string `json:"upgrade_code,omitempty"`
}

// SourceStatement is what one consulted source stated, and when it was read.
type SourceStatement struct {
	Source  string    `json:"source"` // feed | winget | cask | scoop | chocolatey | vendor_page | contributor
	Ref     string    `json:"ref"`
	SeenAt  time.Time `json:"seen_at"`
	Version string    `json:"version,omitempty"`
	URL     string    `json:"url,omitempty"`
	SHA256  Digest    `json:"sha256,omitempty"`
}

// ---- Evidence (machine-written) ----

type Evidence struct {
	Header
	Subject   Subject   `json:"subject"`
	Check     Check     `json:"check"`
	Result    Result    `json:"result"`
	CheckedAt time.Time `json:"checked_at"`

	// LastCheckedAt is the only field updated in place. The signature excludes it.
	LastCheckedAt time.Time `json:"last_checked_at"`

	Checker Checker `json:"checker"`

	// Exactly one is set, matching Check.
	Signature      *SignatureObs      `json:"signature,omitempty"`
	Notarization   *NotarizationObs   `json:"notarization,omitempty"`
	VendorChecksum *VendorChecksumObs `json:"vendor_checksum,omitempty"`
	Availability   *AvailabilityObs   `json:"availability,omitempty"`
	HashReputation *HashReputationObs `json:"hash_reputation,omitempty"`
}

type Subject struct {
	SHA256 Digest `json:"sha256"`
}

type Checker struct {
	Name    string `json:"name"`
	Version string `json:"version"`
	Runner  string `json:"runner"`
}

type SignatureObs struct {
	Format          string    `json:"format"` // apple_pkg | apple_code | authenticode | msix
	TeamID          string    `json:"team_id,omitempty"`
	SubjectO        string    `json:"subject_o,omitempty"`
	SubjectCN       string    `json:"subject_cn,omitempty"`
	Authority       []string  `json:"authority"`
	SignedAt        time.Time `json:"signed_at,omitempty"`
	MatchesManifest bool      `json:"matches_manifest"` // signer equals the one the manifest states
}

// NotarizationObs holds Apple's own assessment, from Apple's tools on a macOS runner.
// The strings are Apple's, copied as given.
type NotarizationObs struct {
	Tool       string `json:"tool"`       // spctl | stapler | syspolicy_check
	Assessment string `json:"assessment"` // accepted | rejected
	Source     string `json:"source,omitempty"` // for example "Notarized Developer ID"
	Stapled    bool   `json:"stapled"`
}

type VendorChecksumObs struct {
	PublishedAt string `json:"published_at"` // URL the digest was read from
	Algorithm   string `json:"algorithm"`
	Published   Digest `json:"published"`
	Matches     bool   `json:"matches"`
}

type AvailabilityObs struct {
	URL        string `json:"url"`
	Status     int    `json:"status"`
	ServedHash Digest `json:"served_sha256,omitempty"`
}

// HashReputationObs holds what VirusTotal reports for the digest, under VirusTotal's own field names.
// The registry uploads nothing, scans nothing and adds no verdict.
type HashReputationObs struct {
	Provider          string         `json:"provider"` // virustotal
	Known             bool           `json:"known"`    // false when VirusTotal has never seen the digest
	LastAnalysisStats map[string]int `json:"last_analysis_stats,omitempty"`
	LastAnalysisDate  time.Time      `json:"last_analysis_date,omitempty"`
	Reputation        int            `json:"reputation,omitempty"`
	Report            string         `json:"report,omitempty"` // link to the VirusTotal report
}

// ---- Notice (append-only) ----

type Notice struct {
	Header
	Type     string    `json:"type"` // withdrawn | signer_transition
	Product  ProductID `json:"product"`
	Channel  string    `json:"channel,omitempty"`
	Version  string    `json:"version,omitempty"`
	SHA256   Digest    `json:"sha256,omitempty"`
	Reason   string    `json:"reason"`
	IssuedAt time.Time `json:"issued_at"`
	IssuedBy string    `json:"issued_by"`
}

// ---- Views (compiled; they add no facts) ----

// ProductView answers: what is the latest, and what versions exist?
type ProductView struct {
	Header
	GeneratedAt time.Time     `json:"generated_at"`
	Product     ProductFacts  `json:"product"`
	Channels    []ChannelView `json:"channels"`
}

// ProductFacts is the manifest's stated facts, copied unchanged.
// It is Product without the header, channels and discovery rules.
type ProductFacts struct {
	ID         ProductID   `json:"id"`
	Type       ProductType `json:"type"`
	Name       string      `json:"name"`
	Vendor     Vendor      `json:"vendor"`
	Homepage   string      `json:"homepage,omitempty"`
	Summary    string      `json:"summary,omitempty"`
	Categories []string    `json:"categories,omitempty"`
	Aliases    []string    `json:"aliases,omitempty"`
	Access     string      `json:"access"`
	Lifecycle  string      `json:"lifecycle"`
	MovedTo    ProductID   `json:"moved_to,omitempty"`
	Members    []ProductID `json:"members,omitempty"`
	Related    []Relation  `json:"related,omitempty"`
	Icons      []Icon      `json:"icons,omitempty"`
	Platforms  Platforms   `json:"platforms"`
	External   External    `json:"external,omitempty"`
}

type ChannelView struct {
	ID       string        `json:"id"`
	Track    string        `json:"track"`
	Latest   []LatestEntry `json:"latest"`
	Versions []VersionLine `json:"versions"` // every release, highest first
}

// LatestEntry is the highest version in the channel that has not been withdrawn,
// for one platform, architecture and artifact.
type LatestEntry struct {
	Platform Platform         `json:"platform"`
	Arch     Arch             `json:"arch"`
	Artifact string           `json:"artifact"` // artifact id
	Version  string           `json:"version"`
	URL      string           `json:"url,omitempty"`
	SHA256   Digest           `json:"sha256,omitempty"`
	Checks   map[Check]Result `json:"checks,omitempty"` // newest result of each check
	Flags    []Flag           `json:"flags,omitempty"`
	Release  string           `json:"release"` // path of the ReleaseView
}

type VersionLine struct {
	Version   string     `json:"version"`
	FirstSeen time.Time  `json:"first_seen"`
	Platforms []Platform `json:"platforms"`
	Flags     []Flag     `json:"flags,omitempty"` // flags of its artifacts, taken together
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
	Notices     []Notice       `json:"notices,omitempty"`
}

type ViewArtifact struct {
	Artifact
	Checks map[Check]Evidence `json:"checks,omitempty"` // newest statement of each check, in full
	Flags  []Flag             `json:"flags,omitempty"`
}

// Archive locates one closed year of records in blob storage.
type Archive struct {
	Year       int    `json:"year"`
	BaseURL    string `json:"base_url"`
	TreeDigest Digest `json:"tree_digest"`
}

// Index is signed once per build. It covers every view file by digest.
type Index struct {
	Header
	GeneratedAt time.Time    `json:"generated_at"`
	ExpiresAt   time.Time    `json:"expires_at"` // consumers reject an Index past this time
	Views       []IndexEntry `json:"views"`
	Archives    []Archive    `json:"archives,omitempty"`
}

type IndexEntry struct {
	Path   string `json:"path"`
	SHA256 Digest `json:"sha256"`
}
```

## Conventions

- Field names and enum values are lowercase snake\_case.
- Timestamps are RFC 3339 in UTC. Dates are ISO 8601.
- Digests are lowercase hex, keyed by algorithm. `sha256` is always present when any digest is.
- Vendor and product slugs match `[a-z0-9][a-z0-9-]*`.
- Platforms: `macos`, `windows`. Architectures: `x64`, `arm64`, `x86`, `universal`.
- Documents are canonicalised with RFC 8785 before signing.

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

## Open questions

None. Every decision in this document is agreed. The next step is to write the JSON Schema from it.
