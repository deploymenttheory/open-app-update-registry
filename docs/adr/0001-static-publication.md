# Generate the website and JSON resources from one snapshot

Readers should see the same file pins in the browser and through the API.
Build the static site from one immutable generation and preserve the original JSON bytes under the generation base URL.
Check the Index digests for the freshness file and ProductViews. For each release, use the path and digest
from the corresponding ProductView version line. Resolve all three kinds of path from the same base URL.
Keep browser search separate from the seven protocol document kinds.

This allows HTTP reads without an application server. Search runs in the browser and updates require a new build.
An unsigned preview can demonstrate consistency, but cannot authenticate the publisher.
See the [website research](../research/website-architecture.md) for hosting limits.
