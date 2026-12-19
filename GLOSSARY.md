# Open App Update Registry

The registry associates software releases with the files a vendor distributes and the observations made about them.

## Language

**Product**

An application or suite with a stable identity that survives a rename.

**Candidate**

A possible version reported by a source before the relevant files have been matched.

**Artifact**

One file variant of a **Product** for a particular platform and architecture.

**Release**

A **Product** version in a channel with one or more identified **Artifacts**.

**Evidence**

A dated observation about particular bytes under a specific check and context.

**Generation**

A set of product and release views and a freshness file bound to one Index.

**Freshness file**

A map from the digest of unchanged **Evidence** to the time of its latest recheck.

**Preview**

An untrusted **Generation** for inspecting data and testing clients.
