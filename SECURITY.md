# Security

## Reporting a problem

Please report security problems privately through
[GitHub's private reporting form](https://github.com/Spartan2516/heliovyn/security/advisories/new), not in
a public issue.

This is a volunteer project. Fixes go into the latest version, which is the one published at
<https://spartan2516.github.io/heliovyn/>.

## What Heliovyn protects against

- **Rooms leaving the device.** There is no upload code, and the Content Security Policy blocks requests to
  other origins.
- **Harmful room files.** Imported files are limited in size, checked and rebuilt field by field. Text is
  never treated as HTML.

## What it does not protect against

- Someone who can use your browser profile. Rooms are not encrypted.
- Someone you gave a room file to. Files contain the location you set.
- Other sites on `spartan2516.github.io`. Browsers treat them as the same origin, so they could read
  Heliovyn's storage. Host your own copy on its own domain if that matters to you.
