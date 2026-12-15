CREATE TABLE IF NOT EXISTS play_log (
 id INTEGER PRIMARY KEY,
 session TEXT NOT NULL,
 player TEXT NOT NULL,
 contact TEXT NOT NULL,
 step INTEGER NOT NULL,
 message TEXT NOT NULL,
 sent INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS play_session ON play_log(session,id);
CREATE INDEX IF NOT EXISTS play_age ON play_log(sent);
