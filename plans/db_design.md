# Database Design: Music Ministry Organizer

_Source: [project_spec.md](project_spec.md) §5.3 · Date: 2026-11-20 · Database: SQLite file at `data/app.db`_

## 1. The big picture

The database has **four tables**. Think of them like four spreadsheets:

| Table | One row is... | Example |
|---|---|---|
| `song` | one song in the library | "Here I Am, Lord" with its lyrics, chord sheet and YouTube link |
| `event` | one event | "Sunday Mass, Nov 23" |
| `lineup_item` | one slot in one event's lineup | "Entrance → Here I Am, Lord" in the Nov 23 mass |
| `setting` | one app setting | the secret team-link token |

The key idea: **songs and events don't contain each other**. A `lineup_item` row connects them. It says "in *this* event, at *this* position, with *this* label, we sing *this* song".

That's why a song is written once and reused: ten different events can have lineup items pointing at the same song row.

```
 event                    lineup_item                        song
┌────────────────┐       ┌──────────────────────────┐       ┌───────────────────┐
│ id 1           │◄──────│ event_id 1  song_id 7    │──────►│ id 7              │
│ Sunday Mass    │       │ position 1  "Entrance"   │       │ Here I Am, Lord   │
│ 2026-11-23     │◄──────│ event_id 1  song_id 12   │──┐    └───────────────────┘
└────────────────┘       │ position 2  "Offertory"  │  │    ┌───────────────────┐
                         └──────────────────────────┘  └───►│ id 12             │
                                                            │ Take and Receive  │
                                                            └───────────────────┘
```

- One **event** has many **lineup items**.
- One **song** can be used by many **lineup items**, across many events.

## 2. Diagram

```mermaid
erDiagram
    EVENT ||--o{ LINEUP_ITEM : "has slots"
    SONG  ||--o{ LINEUP_ITEM : "is sung in"

    SONG {
        int id PK
        text title
        text author
        text lyrics
        text youtube_url
        text chord_file_path
        text chord_file_mime
        text chord_file_name
        datetime created_at
        datetime updated_at
    }
    EVENT {
        int id PK
        text name
        text event_type
        date date
        text time
        text location
        text notes
        text playlist_url
        text status
        datetime created_at
        datetime updated_at
    }
    LINEUP_ITEM {
        int id PK
        int event_id FK
        int song_id FK
        int position
        text label
        text youtube_url_override
        text note
    }
    SETTING {
        text key PK
        text value
    }
```

## 3. Tables in detail

### 3.1 `song`: the song library

| Column | Type | Required | Meaning | Example |
|---|---|---|---|---|
| `id` | integer | auto | Unique number, assigned by the database | `7` |
| `title` | text | **yes** | Song name | `Here I Am, Lord` |
| `author` | text | no | Composer / artist | `Dan Schutte` |
| `lyrics` | text | no | Full lyrics. A blank line separates slides and stanzas | `I, the Lord of sea and sky…\n\nHere I am, Lord…` |
| `youtube_url` | text | no | Default reference video | `https://www.youtube.com/watch?v=abc123` |
| `chord_file_path` | text | no | Where the uploaded chord sheet is saved on disk | `uploads/song-7-3f9a.pdf` |
| `chord_file_mime` | text | no | File type, so the browser knows how to show it | `application/pdf` or `image/png` |
| `chord_file_name` | text | no | Original file name, shown to the user | `here-i-am-chords.pdf` |
| `created_at`, `updated_at` | datetime | auto | When the song was added or last changed | `2026-11-20 21:14` |

**The chord sheet file itself is not stored in the database.** It's saved as a normal file in `data/uploads/`, and the database only remembers its path. This keeps the database small and the files easy to back up.

### 3.2 `event`

| Column | Type | Required | Meaning | Example |
|---|---|---|---|---|
| `id` | integer | auto | Unique number | `1` |
| `name` | text | **yes** | Event name | `Sunday Mass` |
| `event_type` | text | no | Free text, with suggestions in the UI | `Mass`, `Conference`, `Worship Night` |
| `date` | date | **yes** | Event day (`YYYY-MM-DD`) | `2026-11-23` |
| `time` | text | no | Start time | `09:00` |
| `location` | text | no | Where | `Main church` |
| `notes` | text | no | Anything for the team | `Call time 8:15` |
| `playlist_url` | text | no | YouTube playlist the admin built | `https://www.youtube.com/playlist?list=PL…` |
| `status` | text | **yes** | `draft` or `final` (default `draft`) | `draft` |
| `created_at`, `updated_at` | datetime | auto | Timestamps | |

### 3.3 `lineup_item`: one slot in an event's lineup

| Column | Type | Required | Meaning | Example |
|---|---|---|---|---|
| `id` | integer | auto | Unique number | `31` |
| `event_id` | integer | **yes** | Which event this slot belongs to (points to `event.id`) | `1` |
| `song_id` | integer | **yes** | Which song is sung (points to `song.id`) | `7` |
| `position` | integer | **yes** | Order in the lineup: 1, 2, 3… | `1` |
| `label` | text | no | Free text, with suggestions | `Entrance` |
| `youtube_url_override` | text | no | A different version for *this event only*. Empty means use the song's default | `https://youtu.be/xyz789` |
| `note` | text | no | Note for this slot | `Skip verse 3` |

### 3.4 `setting`: small app-wide values

| Column | Type | Meaning | Example |
|---|---|---|---|
| `key` | text (primary key) | Setting name | `team_token` |
| `value` | text | Setting value | `k2J9xQ…` (random, 43 characters) |

v1 has only one setting, `team_token`, the secret part of the team link `/t/<token>`. Regenerating the link replaces this value, so the old link stops working.

The admin password is **not** in the database. It lives in the `.env` file.

## 4. A worked example

The admin has 3 songs in the library:

**`song`**
| id | title | youtube_url | chord_file_path |
|---|---|---|---|
| 7 | Here I Am, Lord | …watch?v=abc | uploads/song-7.pdf |
| 12 | Take and Receive | …watch?v=def | uploads/song-12.png |
| 15 | Go Make a Difference | …watch?v=ghi | _(empty)_ |

They create the Nov 23 mass:

**`event`**
| id | name | date | status |
|---|---|---|---|
| 1 | Sunday Mass | 2026-11-23 | final |

**`lineup_item`**
| id | event_id | song_id | position | label | youtube_url_override |
|---|---|---|---|---|---|
| 31 | 1 | 7 | 1 | Entrance | |
| 32 | 1 | 12 | 2 | Offertory | …youtu.be/xyz (a different version) |
| 33 | 1 | 15 | 3 | Recessional | |

When the team opens the event, the app reads event 1, then its lineup items sorted by `position`, then the song for each item.

- Slot 32 shows the override video instead of the song's default.
- The chord packet warns that song 15 has no chord sheet.

### Duplicating for the next week

The admin clicks **Duplicate** on event 1, sets the date to Nov 30, and swaps the recessional for song 9:

**`event`** gets a new row:
| id | name | date | status |
|---|---|---|---|
| 1 | Sunday Mass | 2026-11-23 | final |
| **2** | **Sunday Mass** | **2026-11-30** | **draft** |

**`lineup_item`** gets 3 new rows that point to event 2:
| id | event_id | song_id | position | label | youtube_url_override |
|---|---|---|---|---|---|
| 31 | 1 | 7 | 1 | Entrance | |
| 32 | 1 | 12 | 2 | Offertory | …youtu.be/xyz |
| 33 | 1 | 15 | 3 | Recessional | |
| **34** | **2** | **7** | **1** | **Entrance** | |
| **35** | **2** | **12** | **2** | **Offertory** | **…youtu.be/xyz** |
| **36** | **2** | **9** | **3** | **Recessional** | |

The **songs are not copied**: both events point to the same song rows. Only the event and its lineup slots are copied, so changing the Nov 30 lineup never touches Nov 23.

## 5. Rules the database enforces

| Situation | What happens | Why |
|---|---|---|
| Delete an event | Its lineup items are deleted too (**cascade**). Songs stay | Slots have no meaning without their event |
| Delete a song that is used in any lineup | **Blocked** (**restrict**). The app lists the events that use it | Prevents events with missing songs |
| Delete an unused song | Allowed. Its chord file is also removed from `data/uploads/` | Keeps the uploads folder clean |
| Edit a song's lyrics or chord sheet | The change shows in **every** event that uses the song, past and future | One song row is shared. See open question below |
| Reorder the lineup | The `position` numbers are rewritten as 1, 2, 3… | Simple, with no gaps |
| Same song twice in one event | Allowed | e.g. reprise at the end |
| `status` other than `draft`/`final` | Rejected | Check constraint |

**Indexes** speed up common lookups:
- `lineup_item(event_id, position)` loads a lineup in order.
- `lineup_item(song_id)` checks "is this song used?" before a delete.
- `event(date)` lists upcoming and past events.
- `song(title)` powers library search.

**No table for suggestions.** Event type and label suggestions come from a built-in list plus the distinct values already in `event.event_type` and `lineup_item.label`.

## 6. What a read looks like (for the curious)

Loading one event's lineup in order, with song details:

```sql
SELECT li.position, li.label, s.title, s.author,
       COALESCE(li.youtube_url_override, s.youtube_url) AS video
FROM lineup_item li
JOIN song s ON s.id = li.song_id
WHERE li.event_id = 1
ORDER BY li.position;
```

In the code, SQLModel (Python) writes these queries for us. This shows only what happens underneath.

## 7. Open questions

- **Editing a song changes old events too.** That's usually what you want, for example fixing a typo in the lyrics. It also means a past event's printout would look different if reprinted later. v1 accepts this. If it matters, a later version can save a snapshot of the lyrics when an event is marked Final.
- **One chord file per song.** If songs need several files (guitar, bass, piano), the chord-file columns would move into their own `song_file` table, with many files per song.
- **Song usage history** ("last sung on…") needs no new table. It can be calculated from `lineup_item` + `event.date`.
