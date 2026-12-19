# Pilot source notes

[pilot.json](pilot.json) records fixed examples for testing selectors and product identities offline.
These versions are examples, not a list of current releases. The engine tests execute CEL.
The signers below are expected identities. Only a native check of the exact retrieved bytes can
establish a signature or notarisation result. Hold a discrepancy for review.

## Firefox

Use only LATEST_FIREFOX_VERSION from [Mozilla product details](https://product-details.mozilla.org/1.0/firefox_versions.json).
The [macOS archive](https://archive.mozilla.org/pub/firefox/releases/120.0/mac/en-US/) and
[Windows archive](https://archive.mozilla.org/pub/firefox/releases/120.0/win64/en-US/) list the en-US installer names.
Both locations use the archive host, with the same version in the directory and file name.

- [Apple’s browser identities](https://github.com/apple/password-manager-resources/blob/main/quirks/web-browser-extension-distribution-information.json)
  link org.mozilla.firefox to 43AQ936H96. [Mozilla’s verification notes](https://bugzilla.mozilla.org/show_bug.cgi?id=2005525)
  also show the team. This does not assert notarisation of any individual PKG.
- [WinGet’s MSI entry](https://github.com/microsoft/winget-pkgs/blob/master/manifests/m/Mozilla/Firefox/120.0/Mozilla.Firefox.installer.yaml)
  records the Windows display name. [An observed Firefox MSI certificate](https://tria.ge/251229-nlvbgscs2h/static1)
  identifies Mozilla Corporation as the signing organisation.
- Compare [Homebrew Firefox](https://formulae.brew.sh/cask/firefox) and
  [Chocolatey Firefox](https://community.chocolatey.org/packages/Firefox) at product level.
  A DMG or EXE cannot corroborate a PKG or MSI digest.

## PowerShell

[Release assets](https://github.com/PowerShell/PowerShell/releases/expanded_assets/v7.6.0) show the exact, case-sensitive file names.
A GitHub release download starts at github.com and can redirect to release-assets.githubusercontent.com.
The selectors match the ordinary filenames even on an LTS release. Drafts, prereleases and filenames with an LTS suffix are excluded.

- [Packaging source](https://github.com/PowerShell/PowerShell/blob/v7.6.0/tools/packaging/packaging.psm1),
  [bundle details](https://github.com/PowerShell/PowerShell/issues/27587) and
  [installer assessment](https://github.com/PowerShell/PowerShell/issues/18353) identify the package,
  bundle and Microsoft installer team UBF8T346G9.
- [MSI installation log](https://github.com/PowerShell/PowerShell/issues/16667) and
  [publisher information](https://github.com/PowerShell/PowerShell/issues/27993) identify the product and publisher.
- Compare [WinGet PowerShell](https://github.com/microsoft/winget-pkgs/blob/master/manifests/m/Microsoft/PowerShell/7.6.0.0/Microsoft.PowerShell.installer.yaml)
  and [Chocolatey powershell-core](https://community.chocolatey.org/packages/powershell-core).
  Homebrew lists [stable PowerShell as a formula](https://formulae.brew.sh/formula/powershell).
  Its [preview cask](https://formulae.brew.sh/cask/powershell%40preview) is a different channel.
