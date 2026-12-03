# Dhikr audio

The seven bundled adhkar recordings live in `public/audio/dhikr/` and are
seeded as the initial Audio entries in the database migration. They also form
the audio-only fallback used when the database is unavailable. Admin-uploaded
audio/video is stored separately under `DHIKR_MEDIA_DIR` (see
`docs/DHIKR-ADMIN.md`); deleting a seeded row never deletes these bundled
files.

Keeping the seed clips local means playback works without a third-party
request and the CSP does not need another media host for them.

## Source

| App file | Upstream item | Recitation |
|---|---|---|
| `subhanallah.mp3` | `audio/240.mp3` | Hamad Al-Duraihim |
| `alhamdulillah.mp3` | `audio/1.mp3` | Hamad Al-Duraihim |
| `allahuakbar.mp3` | `audio/241.mp3` | Hamad Al-Duraihim |
| `lailahaillallah.mp3` | `audio/245.mp3` | Hamad Al-Duraihim |
| `astaghfirullah.mp3` | `audio/96.mp3` | Hamad Al-Duraihim |
| `lahawla.mp3` | `audio/16.mp3` | Hamad Al-Duraihim |
| `subhanallahiwabihamdihi.mp3` | `audio/91.mp3` | Hamad Al-Duraihim |

Upstream dataset: <https://github.com/rn0x/Adhkar-json> (read-only since 2023),
derived from *Hisn al-Muslim*. Its README states that the files are free to use
and carries no further stated licence; this source note is kept so the
provenance is auditable. If the recordings are replaced with another reciter,
update this table and the `src/lib/dhikr-content.ts` file names together.
