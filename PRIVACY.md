# Privacy

The Nightstand is local-first by architecture, not by promise.

## What is stored

- **Books and reading data:** title, author, status, dates, rating, pages, format, tags,
  review, quote, ISBN, timestamps.
- **The lookup cache:** Open Library search results you asked for, so they work offline.
- **Settings:** chosen folders, last publish/backup timestamps, last restore time.
- **Nothing else.** No account, no profile, no analytics identifiers, no device
  fingerprint, no telemetry queue.

## Where it lives

| Version | Live database |
| --- | --- |
| Web / local server | `data/nightstand.db` in the app folder |
| Mac app | `~/Library/Application Support/The Nightstand/data/nightstand.db` |

Set `NIGHTSTAND_DATA` to use a different folder.

Backups are explicit: when a backup folder is set, the app writes a consistent SQLite
snapshot and a plain `books.json` into that folder after every change. Point it at Proton
Drive, iCloud Drive, or an external disk. The app does not upload anything itself; your
sync client is the thing that moves files.

## Network

The only outbound request is a search to `openlibrary.org` that you trigger with **Look up**.
There are no CDN scripts, remote fonts, analytics, error reporting, update checks, or
background pings. The desktop build disables Chromium background networking.

The local API binds to `127.0.0.1` only. It is not reachable from the network.

## Deleting data

**Settings → Leaving → Empty the shelf** deletes every book, tag and review. It does not
delete backups you made in another folder; those are yours to keep or remove. Remove the
database file to delete the app's local store entirely.

## Verify it

- Read `server/`, `electron/main.cjs` and `src/` — the app is small enough to audit.
- Watch it with Little Snitch or Radio Silence. You should see no traffic until you press
  **Look up**.
- Turn off the network and use the shelf, import, edit, export and cached lookups. All but
  a brand-new Open Library lookup should work.

If something here does not match the code, that is a bug, and a privacy bug is the kind we
want to hear about first.
