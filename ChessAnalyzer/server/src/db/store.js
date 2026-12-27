import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export const migrations = [
  `
CREATE TABLE players(id INTEGER PRIMARY KEY,name TEXT COLLATE NOCASE UNIQUE NOT NULL,daily INTEGER DEFAULT 0,lastSync TEXT,lastDay TEXT);
INSERT INTO players(name) VALUES ('fabrikanten');
CREATE TABLE games(id INTEGER PRIMARY KEY, white TEXT NOT NULL COLLATE NOCASE,black TEXT NOT NULL COLLATE NOCASE,
 result TEXT NOT NULL, ended TEXT,whiteRating INTEGER,blackRating INTEGER,speed TEXT,control TEXT,opening TEXT,
 event TEXT,round TEXT,rated INTEGER,codes TEXT,reviewed INTEGER DEFAULT 0,revision INTEGER NOT NULL DEFAULT 1,
 fingerprint TEXT NOT NULL,ambiguous INTEGER DEFAULT 0);
CREATE INDEX white_games ON games(white,ended);
CREATE INDEX black_games ON games(black,ended);
CREATE INDEX game_match ON games(fingerprint);
CREATE TABLE aliases(url TEXT PRIMARY KEY, game INTEGER NOT NULL REFERENCES games);
CREATE TABLE revisions(game INTEGER REFERENCES games,rev INTEGER,pgn TEXT NOT NULL,start TEXT NOT NULL,history TEXT NOT NULL,PRIMARY KEY(game,rev));
CREATE TABLE plies(game INTEGER,rev INTEGER,ply INTEGER, number INTEGER,mover TEXT,san TEXT,uci TEXT,fen TEXT,clock REAL,
 PRIMARY KEY(game,rev,ply),FOREIGN KEY(game,rev) REFERENCES revisions);
CREATE TABLE notes(game INTEGER,rev INTEGER,ply INTEGER,note TEXT DEFAULT '',tags TEXT DEFAULT '',bookmark INTEGER DEFAULT 0,
 PRIMARY KEY(game,rev,ply),FOREIGN KEY(game,rev) REFERENCES revisions);
CREATE TABLE rejected(id INTEGER PRIMARY KEY,source TEXT,reason TEXT,pgn TEXT,stamp TEXT,UNIQUE(source,reason,pgn));
CREATE TABLE runs(id INTEGER PRIMARY KEY,game INTEGER,rev INTEGER,identity TEXT,config TEXT,state TEXT DEFAULT 'partial',created TEXT,finished TEXT,
 FOREIGN KEY(game,rev) REFERENCES revisions);
CREATE TABLE positions(run INTEGER REFERENCES runs,ply INTEGER,restriction TEXT DEFAULT '',score TEXT NOT NULL,ms INTEGER,
 PRIMARY KEY(run,ply,restriction));
CREATE TABLE jobs(id INTEGER PRIMARY KEY,kind TEXT,jobKey TEXT,payload TEXT,run INTEGER REFERENCES runs,state TEXT DEFAULT 'queued',
 priority INTEGER DEFAULT 0,night INTEGER DEFAULT 0,progress INTEGER DEFAULT 0,total INTEGER,lease INTEGER,tries INTEGER DEFAULT 0,
 error TEXT,created TEXT,startedDay TEXT);
CREATE INDEX queue ON jobs(state,priority);
CREATE UNIQUE INDEX active ON jobs(jobKey) WHERE state IN ('queued','running','paused');
CREATE TABLE cards(id INTEGER PRIMARY KEY,key TEXT UNIQUE,fen TEXT,side TEXT,due TEXT,streak INTEGER DEFAULT 0,active INTEGER DEFAULT 1);
CREATE INDEX practice_day ON cards(active,due);
CREATE TABLE sources(card INTEGER REFERENCES cards,run INTEGER REFERENCES runs,ply INTEGER,original TEXT,best TEXT,played TEXT,reason TEXT,
 PRIMARY KEY(card,run,ply));
CREATE TABLE attempts(id INTEGER PRIMARY KEY,card INTEGER REFERENCES cards,run INTEGER REFERENCES runs,ply INTEGER,stamp TEXT,move TEXT,status TEXT,hint INTEGER,answer TEXT);
CREATE TABLE checkpoints(path TEXT PRIMARY KEY,etag TEXT,modified TEXT,expires INTEGER,months TEXT,stamp TEXT,summary TEXT);
CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
`,
  `
CREATE TABLE coach(id INTEGER PRIMARY KEY, created TEXT NOT NULL, updated TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE coachMoves(
  coach INTEGER NOT NULL REFERENCES coach(id) ON DELETE CASCADE, ply INTEGER NOT NULL CHECK(ply>0),
  stamp TEXT NOT NULL, day TEXT NOT NULL, phase TEXT NOT NULL CHECK(phase IN ('opening','middle','end')),
  label TEXT NOT NULL, correct INTEGER NOT NULL CHECK(correct IN (0,1)),
  xp INTEGER NOT NULL CHECK(xp BETWEEN 0 AND 3), PRIMARY KEY(coach,ply));
CREATE INDEX coachDay ON coachMoves(day);
CREATE TABLE dailyDrills(
  day TEXT NOT NULL, player TEXT NOT NULL COLLATE NOCASE, slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 3),
  key TEXT NOT NULL, run INTEGER NOT NULL REFERENCES runs, ply INTEGER NOT NULL CHECK(ply BETWEEN 1 AND 20),
  misses INTEGER NOT NULL CHECK(misses>0), visits INTEGER NOT NULL CHECK(visits>=misses),
  deep INTEGER NOT NULL CHECK(deep IN (0,1)),
  PRIMARY KEY(day,player,slot), UNIQUE(day,player,key));
CREATE TABLE openingTries(
  day TEXT NOT NULL, key TEXT NOT NULL, stamp TEXT NOT NULL, run INTEGER NOT NULL REFERENCES runs,
  ply INTEGER NOT NULL CHECK(ply BETWEEN 1 AND 20), move TEXT,
  status TEXT NOT NULL CHECK(status IN ('pass','fail','hint')),
  deep INTEGER NOT NULL CHECK(deep IN (0,1)), label TEXT NOT NULL, line INTEGER,
  PRIMARY KEY(day,key));
CREATE TABLE lessonTries(
  day TEXT NOT NULL, moves TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('w','b','both')),
  memory INTEGER NOT NULL CHECK(memory IN (0,1)), stamp TEXT NOT NULL, lesson TEXT NOT NULL,
  label TEXT NOT NULL, xp INTEGER NOT NULL CHECK(xp IN (3,9,12)),
  PRIMARY KEY(day,moves,role,memory));
`,
]
export const now = () => new Date().toISOString()
export class Store {
  constructor(dir, steps = migrations) {
    this.dir = dir
    if (dir) mkdirSync(dir, { recursive: true })
    this.db = new DatabaseSync(dir ? join(dir, 'chess-analyzer.db') : ':memory:')
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000')
    const version = this.get('PRAGMA user_version').user_version
    if (version > steps.length) throw Error('Databasen kräver en nyare version')
    for (let i = version; i < steps.length; i++) {
      if (version) this.backup('before-v' + (i + 1))
      this.tx(() => this.db.exec(steps[i] + '; PRAGMA user_version=' + (i + 1)))
    }
    if (dir) this.backup()
  }
  get(sql, ...args) {
    return this.db.prepare(sql).get(...args)
  }
  all(sql, ...args) {
    return this.db.prepare(sql).all(...args)
  }
  run(sql, ...args) {
    return this.db.prepare(sql).run(...args)
  }
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      this.db.exec('COMMIT')
      return value
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  setting(key, fallback) {
    const row = this.get('SELECT value FROM settings WHERE key=?', key)
    return row ? JSON.parse(row.value) : fallback
  }
  set(key, value) {
    this.run('INSERT OR REPLACE INTO settings VALUES(?,?)', key, JSON.stringify(value))
  }
  backup(type = 'daily') {
    if (!this.dir) return
    const folder = join(this.dir, 'backups')
    mkdirSync(folder, { recursive: true })
    const path = join(
      folder,
      type + '-' + now().replaceAll(':', '-') + '-' + randomUUID().slice(0, 8) + '.db',
    )
    this.run('VACUUM INTO ?', path)
    if (type === 'daily')
      for (const f of readdirSync(folder)
        .filter((f) => /^daily-.*\.db$/.test(f))
        .sort()
        .slice(0, -30))
        unlinkSync(join(folder, f))
    return path
  }
  game(id, rev) {
    const row = this.get(
      `SELECT games.*,r.* FROM games JOIN revisions r ON r.game=games.id AND r.rev=coalesce(?,games.revision) WHERE games.id=?`,
      rev ?? null,
      id,
    )
    if (!row) return
    row.plies = this.all('SELECT * FROM plies WHERE game=? AND rev=? ORDER BY ply', id, row.rev)
    row.notes = this.all('SELECT * FROM notes WHERE game=? AND rev=?', id, row.rev)
    return row
  }
  close() {
    this.db.close()
  }
}
