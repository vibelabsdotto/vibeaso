import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

let connection: DatabaseSync | undefined;
export function db() {
  if (connection) return connection;
  const dir = process.env.VIBEASO_DATA_DIR || "/data";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(join(dir, "vibeaso.sqlite"));
  database.exec(`
 PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS attempts(time INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS apps(
 id INTEGER PRIMARY KEY,appId TEXT NOT NULL,country TEXT NOT NULL,name TEXT NOT NULL,bundle TEXT,seller TEXT,
 daily INTEGER DEFAULT 0,nextRun INTEGER,queued INTEGER DEFAULT 0,lease INTEGER DEFAULT 0,
 checked TEXT,issue TEXT,limited INTEGER DEFAULT 0,UNIQUE(appId,country));
 CREATE TABLE IF NOT EXISTS keywords(
 id INTEGER PRIMARY KEY AUTOINCREMENT,scope INTEGER REFERENCES apps ON DELETE CASCADE,
 term TEXT NOT NULL,issue TEXT,UNIQUE(scope,term));
 CREATE TABLE IF NOT EXISTS snapshots(
 id INTEGER PRIMARY KEY,keyword INTEGER REFERENCES keywords ON DELETE CASCADE,
 at TEXT NOT NULL,rank INTEGER,results TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS timeline ON snapshots(keyword,id DESC);
 CREATE TABLE IF NOT EXISTS ratings(
 scope INTEGER REFERENCES apps ON DELETE CASCADE,at TEXT,average REAL,count INTEGER,PRIMARY KEY(scope,at));
 CREATE TABLE IF NOT EXISTS reviews(
 scope INTEGER REFERENCES apps ON DELETE CASCADE,reviewId TEXT,at TEXT,stars INTEGER,title TEXT,content TEXT,
 PRIMARY KEY(scope,reviewId));
 CREATE TABLE IF NOT EXISTS metrics(
 appId TEXT,source TEXT,date TEXT,metrics TEXT NOT NULL,PRIMARY KEY(appId,source,date));
 `);
  connection = database;
  return database;
}
export function all<T>(sql: string, ...args: SQLInputValue[]) {
  return db()
    .prepare(sql)
    .all(...args)
    .map((row) => ({ ...row }) as T);
}
export function one<T>(sql: string, ...args: SQLInputValue[]) {
  const row = db()
    .prepare(sql)
    .get(...args);
  return row ? ({ ...row } as T) : undefined;
}
export function run(sql: string, ...args: SQLInputValue[]) {
  return db()
    .prepare(sql)
    .run(...args);
}
export function atomic<T>(fn: () => T) {
  db().exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db().exec("COMMIT");
    return value;
  } catch (e) {
    db().exec("ROLLBACK");
    throw e;
  }
}
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
