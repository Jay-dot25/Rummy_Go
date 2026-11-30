import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { DatabaseSync, SQLInputValue, SQLOutputValue } from "node:sqlite";
import { Client, Pool } from "pg";
import { config } from "../config";

// ---------------------------------------------------------------------------
// Database Driver Detection & Placeholder Conversion
// ---------------------------------------------------------------------------

export type DatabaseDriver = "postgresql" | "sqlite";

export function isPostgresUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith("postgres://") || trimmed.startsWith("postgresql://");
}

export function isNeonUrl(url: string | undefined): boolean {
  if (!isPostgresUrl(url)) return false;
  try {
    const parsed = new URL(url!.trim());
    const host = parsed.hostname.toLowerCase();
    return host.endsWith(".neon.tech") || host.endsWith(".neon.build");
  } catch {
    return false;
  }
}

export function isPooledNeonUrl(url: string | undefined): boolean {
  if (!isNeonUrl(url)) return false;
  try {
    const parsed = new URL(url!.trim());
    return parsed.hostname.toLowerCase().includes("-pooler.");
  } catch {
    return false;
  }
}

export function shouldRequirePostgresSsl(
  connectionString: string,
  nodeEnv: string = config.nodeEnv
): boolean {
  if (/[?&]sslmode=disable\b/i.test(connectionString)) {
    return false;
  }
  return (
    nodeEnv === "production" ||
    /[?&]sslmode=(require|verify-ca|verify-full)\b/i.test(connectionString) ||
    isNeonUrl(connectionString)
  );
}

/**
 * Per Neon Postgres best practices, schema migrations (DDL) should use the
 * direct/unpooled connection string (`DATABASE_URL_UNPOOLED`) rather than the
 * PgBouncer pooled connection (`DATABASE_URL`), falling back to `DATABASE_URL`
 * when no unpooled URL is provided.
 */
export function resolveMigrationConnectionString(
  pooledUrl: string,
  unpooledUrl?: string
): string {
  if (unpooledUrl && isPostgresUrl(unpooledUrl)) {
    return unpooledUrl.trim();
  }
  return pooledUrl.trim();
}

export function getDatabaseDriver(url?: string): DatabaseDriver {
  const effectiveUrl = url !== undefined ? url : config.databaseUrl;
  return isPostgresUrl(effectiveUrl) ? "postgresql" : "sqlite";
}

/**
 * Converts SQLite-style `?` parameter placeholders to PostgreSQL `$1, $2, ...`
 * placeholders while preserving any `?` inside single- or double-quoted literals.
 */
export function convertPlaceholdersToPostgres(sql: string): string {
  let out = "";
  let paramIndex = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];

    if (inSingleQuote) {
      out += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          out += sql[i + 1];
          i++;
        } else {
          inSingleQuote = false;
        }
      }
      continue;
    }

    if (inDoubleQuote) {
      out += ch;
      if (ch === '"') {
        if (sql[i + 1] === '"') {
          out += sql[i + 1];
          i++;
        } else {
          inDoubleQuote = false;
        }
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      out += ch;
    } else if (ch === '"') {
      inDoubleQuote = true;
      out += ch;
    } else if (ch === "?") {
      paramIndex += 1;
      out += `$${paramIndex}`;
    } else {
      out += ch;
    }
  }

  return out;
}

// ---------------------------------------------------------------------------
// Record Types (aligned with PostgreSQL & SQLite schemas)
// ---------------------------------------------------------------------------

export interface UserRecord {
  id: string;
  username: string;
  email: string | null;
  passwordHash: string | null;
  profileImage: string | null;
  isGuest: boolean;
  createdAt: string;
  updatedAt: string;
  hostedRooms?: RoomRecord[];
  roomPlayers?: RoomPlayerRecord[];
  gameResults?: GameResultRecord[];
  sentFriends?: FriendRecord[];
  rcvdFriends?: FriendRecord[];
  matchParticipants?: MatchParticipantRecord[];
}

export interface FriendRecord {
  id: string;
  senderId: string;
  receiverId: string;
  status: string;
  createdAt: string;
  sender?: Partial<UserRecord> | null;
  receiver?: Partial<UserRecord> | null;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: "PENDING" | "ACCEPTED" | string;
  createdAt: string;
  updatedAt: string;
  requester?: Partial<UserRecord> | null;
  addressee?: Partial<UserRecord> | null;
}

export interface RoomRecord {
  id: string;
  roomCode: string;
  hostId: string;
  roomName: string;
  maxPlayers: number;
  status: string;
  passwordHash: string | null;
  roundCount: number;
  targetPoints: number;
  gameMode: string;
  entryPoints: number;
  createdAt: string;
  updatedAt: string;
  host?: Partial<UserRecord> | null;
  players?: RoomPlayerRecord[];
  games?: GameRecord[];
}

export interface RoomPlayerRecord {
  id: string;
  roomId: string;
  userId: string;
  seatNumber: number;
  isReady: boolean;
  connectionStatus: string;
  joinedAt: string;
  room?: Partial<RoomRecord> | null;
  user?: Partial<UserRecord> | null;
}

export interface GameRecord {
  id: string;
  roomId: string;
  gameStatus: string;
  roundNumber: number;
  currentTurnPlayerId: string | null;
  wildJokerCard: string | null;
  createdAt: string;
  completedAt: string | null;
  room?: Partial<RoomRecord> | null;
  actions?: GameActionRecord[];
  results?: GameResultRecord[];
}

export interface GameActionRecord {
  id: string;
  gameId: string;
  playerId: string;
  actionType: string;
  actionData: string | null;
  createdAt: string;
  game?: Partial<GameRecord> | null;
}

export interface GameResultRecord {
  id: string;
  gameId: string;
  playerId: string;
  points: number;
  rank: number;
  isWinner: boolean;
  hasDropped: boolean;
  scoreDetail: string | null;
  createdAt: string;
  game?: Partial<GameRecord> | null;
  player?: Partial<UserRecord> | null;
}

export interface MatchRecord {
  id: string;
  roomCode: string;
  gameMode: string;
  targetPoints: number;
  winnerId: string | null;
  roundsPlayed: number;
  durationSeconds: number;
  createdAt: string;
  winner?: Partial<UserRecord> | null;
  participants?: MatchParticipantRecord[];
}

export interface MatchParticipantRecord {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  finalScore: number;
  placement: number;
  isWinner: boolean;
  dropsCount: number;
  falseShowsCount: number;
  createdAt: string;
  match?: Partial<MatchRecord> | null;
  user?: Partial<UserRecord> | null;
}

// ---------------------------------------------------------------------------
// Query Argument Types
// ---------------------------------------------------------------------------

export type TableName =
  | "users"
  | "rooms"
  | "room_players"
  | "games"
  | "game_actions"
  | "game_results"
  | "friends"
  | "friendships"
  | "matches"
  | "match_participants";

type PrimitiveValue = string | number | boolean | null | undefined;

export interface WhereInput {
  OR?: WhereInput[];
  AND?: WhereInput[];
  NOT?: WhereInput | WhereInput[];
  [key: string]: PrimitiveValue | WhereInput | WhereInput[] | Record<string, PrimitiveValue>;
}

export type SelectMap<T> = {
  [K in keyof T]?: boolean;
};

export interface RelationIncludeSpec {
  select?: Record<string, boolean | undefined>;
  include?: IncludeMap;
}

export interface IncludeMap {
  [relationName: string]: boolean | RelationIncludeSpec | undefined;
}

export type OrderDirection = "asc" | "desc" | "ASC" | "DESC";
export type OrderByInput<T> = {
  [K in keyof T]?: OrderDirection;
};

export type SelectedRecord<T, S extends SelectMap<T> | undefined> =
  S extends SelectMap<T>
    ? {
        [K in keyof S as S[K] extends true ? K : never]: K extends keyof T ? T[K] : never;
      }
    : T;

export interface FindOneArgs<T, S extends SelectMap<T> | undefined = undefined> {
  where?: WhereInput;
  select?: S;
  include?: IncludeMap;
}

export interface FindManyArgs<T, S extends SelectMap<T> | undefined = undefined> {
  where?: WhereInput;
  select?: S;
  include?: IncludeMap;
  orderBy?: OrderByInput<T>;
  take?: number;
  skip?: number;
}

export interface CreateArgs<TData> {
  data: TData;
}

export interface UpdateArgs<TData> {
  where: WhereInput;
  data: TData;
}

export interface UpsertArgs<TCreate, TUpdate> {
  where: WhereInput;
  create: TCreate;
  update: TUpdate;
}

export interface DeleteArgs {
  where: WhereInput;
}

export interface CountArgs {
  where?: WhereInput;
}

// ---------------------------------------------------------------------------
// Schema Metadata & Relations
// ---------------------------------------------------------------------------

interface RelationDef {
  type: "many-to-one" | "one-to-many";
  targetTable: TableName;
  localKey: string; // camelCase field on source record
  targetKey: string; // camelCase field on target record
}

const TABLE_COLUMNS: Record<TableName, ReadonlySet<string>> = {
  users: new Set([
    "id",
    "username",
    "email",
    "password_hash",
    "profile_image",
    "is_guest",
    "created_at",
    "updated_at",
  ]),
  rooms: new Set([
    "id",
    "room_code",
    "host_id",
    "room_name",
    "max_players",
    "status",
    "password_hash",
    "round_count",
    "target_points",
    "game_mode",
    "entry_points",
    "created_at",
    "updated_at",
  ]),
  room_players: new Set([
    "id",
    "room_id",
    "user_id",
    "seat_number",
    "is_ready",
    "connection_status",
    "joined_at",
  ]),
  games: new Set([
    "id",
    "room_id",
    "game_status",
    "round_number",
    "current_turn_player_id",
    "wild_joker_card",
    "created_at",
    "completed_at",
  ]),
  game_actions: new Set([
    "id",
    "game_id",
    "player_id",
    "action_type",
    "action_data",
    "created_at",
  ]),
  game_results: new Set([
    "id",
    "game_id",
    "player_id",
    "points",
    "rank",
    "is_winner",
    "has_dropped",
    "score_detail",
    "created_at",
  ]),
  friends: new Set([
    "id",
    "sender_id",
    "receiver_id",
    "status",
    "created_at",
  ]),
  friendships: new Set([
    "id",
    "requester_id",
    "addressee_id",
    "status",
    "created_at",
    "updated_at",
  ]),
  matches: new Set([
    "id",
    "room_code",
    "game_mode",
    "target_points",
    "winner_id",
    "rounds_played",
    "duration_seconds",
    "created_at",
  ]),
  match_participants: new Set([
    "id",
    "match_id",
    "user_id",
    "username",
    "final_score",
    "placement",
    "is_winner",
    "drops_count",
    "false_shows_count",
    "created_at",
  ]),
};

const RELATIONS: Record<TableName, Record<string, RelationDef>> = {
  users: {
    hostedRooms: { type: "one-to-many", targetTable: "rooms", localKey: "id", targetKey: "hostId" },
    roomPlayers: { type: "one-to-many", targetTable: "room_players", localKey: "id", targetKey: "userId" },
    gameResults: { type: "one-to-many", targetTable: "game_results", localKey: "id", targetKey: "playerId" },
    sentFriends: { type: "one-to-many", targetTable: "friends", localKey: "id", targetKey: "senderId" },
    rcvdFriends: { type: "one-to-many", targetTable: "friends", localKey: "id", targetKey: "receiverId" },
    sentFriendships: { type: "one-to-many", targetTable: "friendships", localKey: "id", targetKey: "requesterId" },
    receivedFriendships: { type: "one-to-many", targetTable: "friendships", localKey: "id", targetKey: "addresseeId" },
    matchParticipants: { type: "one-to-many", targetTable: "match_participants", localKey: "id", targetKey: "userId" },
  },
  rooms: {
    host: { type: "many-to-one", targetTable: "users", localKey: "hostId", targetKey: "id" },
    players: { type: "one-to-many", targetTable: "room_players", localKey: "id", targetKey: "roomId" },
    games: { type: "one-to-many", targetTable: "games", localKey: "id", targetKey: "roomId" },
  },
  room_players: {
    room: { type: "many-to-one", targetTable: "rooms", localKey: "roomId", targetKey: "id" },
    user: { type: "many-to-one", targetTable: "users", localKey: "userId", targetKey: "id" },
  },
  games: {
    room: { type: "many-to-one", targetTable: "rooms", localKey: "roomId", targetKey: "id" },
    actions: { type: "one-to-many", targetTable: "game_actions", localKey: "id", targetKey: "gameId" },
    results: { type: "one-to-many", targetTable: "game_results", localKey: "id", targetKey: "gameId" },
  },
  game_actions: {
    game: { type: "many-to-one", targetTable: "games", localKey: "gameId", targetKey: "id" },
  },
  game_results: {
    game: { type: "many-to-one", targetTable: "games", localKey: "gameId", targetKey: "id" },
    player: { type: "many-to-one", targetTable: "users", localKey: "playerId", targetKey: "id" },
  },
  friends: {
    sender: { type: "many-to-one", targetTable: "users", localKey: "senderId", targetKey: "id" },
    receiver: { type: "many-to-one", targetTable: "users", localKey: "receiverId", targetKey: "id" },
  },
  friendships: {
    requester: { type: "many-to-one", targetTable: "users", localKey: "requesterId", targetKey: "id" },
    addressee: { type: "many-to-one", targetTable: "users", localKey: "addresseeId", targetKey: "id" },
  },
  matches: {
    winner: { type: "many-to-one", targetTable: "users", localKey: "winnerId", targetKey: "id" },
    participants: { type: "one-to-many", targetTable: "match_participants", localKey: "id", targetKey: "matchId" },
  },
  match_participants: {
    match: { type: "many-to-one", targetTable: "matches", localKey: "matchId", targetKey: "id" },
    user: { type: "many-to-one", targetTable: "users", localKey: "userId", targetKey: "id" },
  },
};

const BOOLEAN_FIELDS: ReadonlySet<string> = new Set([
  "isGuest",
  "isReady",
  "isWinner",
  "hasDropped",
  "isHost",
]);

// ---------------------------------------------------------------------------
// Shared Query Adapter (PostgreSQL via pg.Pool + Local SQLite Fallback)
// ---------------------------------------------------------------------------

type SqlRow = Record<string, unknown>;
type QueryParam = string | number | boolean | bigint | null;

interface DbAdapter {
  readonly driver: DatabaseDriver;
  get(sql: string, params?: QueryParam[]): Promise<SqlRow | undefined>;
  all(sql: string, params?: QueryParam[]): Promise<SqlRow[]>;
  run(sql: string, params?: QueryParam[]): Promise<{ changes: number }>;
  close(): Promise<void>;
}

const SQLITE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  profile_image TEXT,
  is_guest INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  room_code TEXT UNIQUE NOT NULL,
  host_id TEXT NOT NULL,
  room_name TEXT NOT NULL,
  max_players INTEGER DEFAULT 6,
  status TEXT DEFAULT 'WAITING',
  password_hash TEXT,
  round_count INTEGER DEFAULT 1,
  target_points INTEGER DEFAULT 101,
  game_mode TEXT DEFAULT 'POOL_RUMMY',
  entry_points INTEGER DEFAULT 80,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS room_players (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  room_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  seat_number INTEGER NOT NULL,
  is_ready INTEGER DEFAULT 0,
  connection_status TEXT DEFAULT 'CONNECTED',
  joined_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (room_id, user_id),
  UNIQUE (room_id, seat_number)
);
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  room_id TEXT NOT NULL,
  game_status TEXT DEFAULT 'IN_PROGRESS',
  round_number INTEGER DEFAULT 1,
  current_turn_player_id TEXT,
  wild_joker_card TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  completed_at TEXT,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS game_actions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  game_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  action_data TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS game_results (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  game_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  points INTEGER DEFAULT 0,
  rank INTEGER DEFAULT 1,
  is_winner INTEGER DEFAULT 0,
  has_dropped INTEGER DEFAULT 0,
  score_detail TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS friends (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  status TEXT DEFAULT 'PENDING',
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (sender_id, receiver_id)
);
CREATE TABLE IF NOT EXISTS friendships (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  requester_id TEXT NOT NULL,
  addressee_id TEXT NOT NULL,
  status TEXT DEFAULT 'PENDING',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (addressee_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (requester_id, addressee_id)
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  room_code TEXT NOT NULL,
  game_mode TEXT NOT NULL DEFAULT 'POOL_RUMMY',
  target_points INTEGER NOT NULL DEFAULT 101,
  winner_id TEXT,
  rounds_played INTEGER NOT NULL DEFAULT 1,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (winner_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS match_participants (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  final_score INTEGER NOT NULL DEFAULT 0,
  placement INTEGER NOT NULL DEFAULT 1,
  is_winner INTEGER NOT NULL DEFAULT 0,
  drops_count INTEGER NOT NULL DEFAULT 0,
  false_shows_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_matches_created_at ON matches(created_at);
CREATE INDEX IF NOT EXISTS idx_matches_game_mode ON matches(game_mode);
CREATE INDEX IF NOT EXISTS idx_match_participants_user_id ON match_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_match_participants_match_id ON match_participants(match_id);
`;

const POSTGRES_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    password_hash TEXT,
    profile_image TEXT,
    is_guest BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    room_code TEXT UNIQUE NOT NULL,
    host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    room_name TEXT NOT NULL,
    max_players INTEGER NOT NULL DEFAULT 6,
    status TEXT NOT NULL DEFAULT 'WAITING',
    password_hash TEXT,
    round_count INTEGER NOT NULL DEFAULT 1,
    target_points INTEGER NOT NULL DEFAULT 101,
    game_mode TEXT NOT NULL DEFAULT 'POOL_RUMMY',
    entry_points INTEGER NOT NULL DEFAULT 80,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS room_players (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seat_number INTEGER NOT NULL,
    is_ready BOOLEAN NOT NULL DEFAULT FALSE,
    connection_status TEXT NOT NULL DEFAULT 'CONNECTED',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (room_id, user_id),
    UNIQUE (room_id, seat_number)
  )`,
  `CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    game_status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    round_number INTEGER NOT NULL DEFAULT 1,
    current_turn_player_id TEXT,
    wild_joker_card TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS game_actions (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL,
    action_type TEXT NOT NULL,
    action_data TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS game_results (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    points INTEGER NOT NULL DEFAULT 0,
    rank INTEGER NOT NULL DEFAULT 1,
    is_winner BOOLEAN NOT NULL DEFAULT FALSE,
    has_dropped BOOLEAN NOT NULL DEFAULT FALSE,
    score_detail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS friends (
    id TEXT PRIMARY KEY,
    sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (sender_id, receiver_id)
  )`,
  `CREATE TABLE IF NOT EXISTS friendships (
    id TEXT PRIMARY KEY,
    requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (requester_id, addressee_id)
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL,
    game_mode TEXT NOT NULL DEFAULT 'POOL_RUMMY',
    target_points INTEGER NOT NULL DEFAULT 101,
    winner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    rounds_played INTEGER NOT NULL DEFAULT 1,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS match_participants (
    id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    final_score INTEGER NOT NULL DEFAULT 0,
    placement INTEGER NOT NULL DEFAULT 1,
    is_winner BOOLEAN NOT NULL DEFAULT FALSE,
    drops_count INTEGER NOT NULL DEFAULT 0,
    false_shows_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE rooms ADD COLUMN IF NOT EXISTS target_points INTEGER DEFAULT 101`,
  `ALTER TABLE rooms ADD COLUMN IF NOT EXISTS game_mode TEXT DEFAULT 'POOL_RUMMY'`,
  `CREATE INDEX IF NOT EXISTS idx_matches_created_at ON matches(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_matches_game_mode ON matches(game_mode)`,
  `CREATE INDEX IF NOT EXISTS idx_match_participants_user_id ON match_participants(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_match_participants_match_id ON match_participants(match_id)`,
];

function createSqliteAdapter(rawUrl: string): DbAdapter {
  const dbPath = rawUrl.startsWith("file:") ? rawUrl.slice(5) : rawUrl;
  if (dbPath !== ":memory:") {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath, { enableForeignKeyConstraints: true });
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SQLITE_SCHEMA_SQL);

  // Safe idempotent column migrations for pre-existing SQLite DB files
  try {
    db.exec("ALTER TABLE rooms ADD COLUMN target_points INTEGER DEFAULT 101;");
  } catch {
    // Column already exists
  }
  try {
    db.exec("ALTER TABLE rooms ADD COLUMN game_mode TEXT DEFAULT 'POOL_RUMMY';");
  } catch {
    // Column already exists
  }
  try {
    db.exec(`
      INSERT OR IGNORE INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
      SELECT id, sender_id, receiver_id, status, created_at, created_at FROM friends;
    `);
  } catch {
    // Legacy table migration optional
  }

  const toSqliteParams = (params: QueryParam[] = []): SQLInputValue[] =>
    params.map((p) => {
      if (typeof p === "boolean") return p ? 1 : 0;
      return p;
    });

  return {
    driver: "sqlite",
    async get(sql: string, params: QueryParam[] = []): Promise<SqlRow | undefined> {
      const row = db.prepare(sql).get(...toSqliteParams(params)) as
        | Record<string, SQLOutputValue>
        | undefined;
      return row;
    },
    async all(sql: string, params: QueryParam[] = []): Promise<SqlRow[]> {
      const rows = db.prepare(sql).all(...toSqliteParams(params)) as Record<
        string,
        SQLOutputValue
      >[];
      return rows;
    },
    async run(sql: string, params: QueryParam[] = []): Promise<{ changes: number }> {
      const res = db.prepare(sql).run(...toSqliteParams(params));
      return { changes: Number(res.changes) };
    },
    async close(): Promise<void> {
      db.close();
    },
  };
}

async function createPostgresAdapter(
  connectionString: string,
  unpooledConnectionString?: string
): Promise<DbAdapter> {
  const requireSsl = shouldRequirePostgresSsl(connectionString);

  // Run idempotent PostgreSQL DDL migrations over the direct/unpooled connection
  // (DATABASE_URL_UNPOOLED) when configured, avoiding PgBouncer transaction-mode pitfalls.
  const migrationUrl = resolveMigrationConnectionString(
    connectionString,
    unpooledConnectionString
  );
  const migrationSsl = shouldRequirePostgresSsl(migrationUrl);
  const migrationClient = new Client({
    connectionString: migrationUrl,
    connectionTimeoutMillis: 15000,
    ...(migrationSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  await migrationClient.connect();
  try {
    for (const stmt of POSTGRES_SCHEMA_STATEMENTS) {
      await migrationClient.query(stmt);
    }
  } finally {
    await migrationClient.end();
  }

  // Runtime application traffic uses node-postgres Pool on pooled DATABASE_URL
  // with Neon scale-to-zero idle resilience.
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    ...(requireSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  // Prevent unhandled error crashes when Neon suspends an idle compute (scale-to-zero)
  pool.on("error", (err) => {
    console.warn("[Postgres Pool] Idle client closed (reconnecting on next query):", err.message);
  });

  return {
    driver: "postgresql",
    async get(sql: string, params: QueryParam[] = []): Promise<SqlRow | undefined> {
      const pgSql = convertPlaceholdersToPostgres(sql);
      const res = await pool.query(pgSql, params);
      return (res.rows[0] as SqlRow | undefined) ?? undefined;
    },
    async all(sql: string, params: QueryParam[] = []): Promise<SqlRow[]> {
      const pgSql = convertPlaceholdersToPostgres(sql);
      const res = await pool.query(pgSql, params);
      return res.rows as SqlRow[];
    },
    async run(sql: string, params: QueryParam[] = []): Promise<{ changes: number }> {
      const pgSql = convertPlaceholdersToPostgres(sql);
      const res = await pool.query(pgSql, params);
      return { changes: res.rowCount ?? 0 };
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}

let activeAdapter: DbAdapter | null = null;
let activeUrl: string | null = null;
let adapterInitPromise: Promise<DbAdapter> | null = null;

async function getAdapter(): Promise<DbAdapter> {
  const targetUrl = config.databaseUrl;
  if (activeAdapter && activeUrl === targetUrl) {
    return activeAdapter;
  }

  if (adapterInitPromise && activeUrl === targetUrl) {
    return adapterInitPromise;
  }

  // Close previous connection if DATABASE_URL changed (e.g., isolated test runs)
  if (activeAdapter) {
    const prev = activeAdapter;
    activeAdapter = null;
    activeUrl = null;
    adapterInitPromise = null;
    try {
      await prev.close();
    } catch {
      // Ignore close error during swap
    }
  }

  activeUrl = targetUrl;
  adapterInitPromise = (async () => {
    try {
      const adapter = isPostgresUrl(targetUrl)
        ? await createPostgresAdapter(targetUrl, config.databaseUrlUnpooled)
        : createSqliteAdapter(targetUrl);
      activeAdapter = adapter;
      return adapter;
    } catch (err) {
      activeUrl = null;
      adapterInitPromise = null;
      throw err;
    }
  })();

  return adapterInitPromise;
}

// ---------------------------------------------------------------------------
// Conversion, Validation & SQL Query Helpers
// ---------------------------------------------------------------------------

type CamelRecord = Record<string, unknown>;

function camelToSnake(key: string): string {
  return key.replace(/([A-Z])/g, "_$1").toLowerCase();
}

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

function assertValidColumn(tableName: TableName, camelOrSnakeKey: string): string {
  const col = camelToSnake(camelOrSnakeKey);
  if (!TABLE_COLUMNS[tableName].has(col)) {
    throw new Error(`Invalid column "${camelOrSnakeKey}" for table "${tableName}"`);
  }
  return col;
}

function toSqlParam(value: unknown, driver: DatabaseDriver): QueryParam {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") {
    return driver === "postgresql" ? value : value ? 1 : 0;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (
    typeof value === "number" ||
    typeof value === "string" ||
    typeof value === "bigint"
  ) {
    return value;
  }
  throw new Error(`Unsupported SQL input value type: ${typeof value}`);
}

function rowToCamel(row: SqlRow): CamelRecord {
  const result: CamelRecord = {};
  for (const [key, value] of Object.entries(row)) {
    const camelKey = snakeToCamel(key);
    if (BOOLEAN_FIELDS.has(camelKey)) {
      if (typeof value === "number") {
        result[camelKey] = value === 1;
      } else if (typeof value === "boolean") {
        result[camelKey] = value;
      } else {
        result[camelKey] = Boolean(value);
      }
    } else if (value instanceof Date) {
      result[camelKey] = value.toISOString();
    } else {
      result[camelKey] = value;
    }
  }
  return result;
}

function dataToSnake(
  tableName: TableName,
  data: object,
  driver: DatabaseDriver
): Record<string, QueryParam> {
  const result: Record<string, QueryParam> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    const col = assertValidColumn(tableName, key);
    result[col] = toSqlParam(value, driver);
  }
  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface CompiledWhere {
  sql: string;
  params: QueryParam[];
}

function compileWhere(
  tableName: TableName,
  where: WhereInput | undefined,
  driver: DatabaseDriver
): CompiledWhere {
  if (!where) return { sql: "", params: [] };

  const clauses: string[] = [];
  const params: QueryParam[] = [];

  for (const [key, val] of Object.entries(where)) {
    if (val === undefined) continue;

    if (key === "OR" && Array.isArray(val)) {
      const subClauses: string[] = [];
      for (const sub of val) {
        const compiled = compileWhere(tableName, sub, driver);
        if (compiled.sql) {
          subClauses.push(`(${compiled.sql})`);
          params.push(...compiled.params);
        }
      }
      if (subClauses.length > 0) {
        clauses.push(`(${subClauses.join(" OR ")})`);
      }
    } else if (key === "AND" && Array.isArray(val)) {
      const subClauses: string[] = [];
      for (const sub of val) {
        const compiled = compileWhere(tableName, sub, driver);
        if (compiled.sql) {
          subClauses.push(`(${compiled.sql})`);
          params.push(...compiled.params);
        }
      }
      if (subClauses.length > 0) {
        clauses.push(`(${subClauses.join(" AND ")})`);
      }
    } else if (key === "NOT") {
      const items = Array.isArray(val) ? val : [val];
      const subClauses: string[] = [];
      for (const sub of items) {
        if (isPlainObject(sub)) {
          const compiled = compileWhere(tableName, sub as WhereInput, driver);
          if (compiled.sql) {
            subClauses.push(`(${compiled.sql})`);
            params.push(...compiled.params);
          }
        }
      }
      if (subClauses.length > 0) {
        clauses.push(`NOT (${subClauses.join(" OR ")})`);
      }
    } else if (isPlainObject(val)) {
      // Compound unique key object (e.g. roomId_userId: { roomId, userId })
      const compiled = compileWhere(tableName, val as WhereInput, driver);
      if (compiled.sql) {
        clauses.push(`(${compiled.sql})`);
        params.push(...compiled.params);
      }
    } else {
      const col = assertValidColumn(tableName, key);
      if (val === null) {
        clauses.push(`${col} IS NULL`);
      } else {
        clauses.push(`${col} = ?`);
        params.push(toSqlParam(val, driver));
      }
    }
  }

  return {
    sql: clauses.join(" AND "),
    params,
  };
}

function applySelect(
  record: CamelRecord,
  select: Record<string, boolean | undefined> | undefined,
  includedKeys?: ReadonlySet<string>
): CamelRecord {
  if (!select) return record;
  const filtered: CamelRecord = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled === true && key in record) {
      filtered[key] = record[key];
    }
  }
  if (includedKeys) {
    for (const relKey of includedKeys) {
      if (relKey in record) {
        filtered[relKey] = record[relKey];
      }
    }
  }
  return filtered;
}

function isRelationIncludeSpec(
  value: boolean | RelationIncludeSpec
): value is RelationIncludeSpec {
  return typeof value === "object" && value !== null;
}

async function hydrateRelations(
  adapter: DbAdapter,
  tableName: TableName,
  record: CamelRecord,
  include: IncludeMap | undefined
): Promise<ReadonlySet<string>> {
  const includedKeys = new Set<string>();
  if (!include) return includedKeys;

  const tableRelations = RELATIONS[tableName];

  for (const [relName, relSpec] of Object.entries(include)) {
    if (!relSpec) continue;
    const relDef = tableRelations[relName];
    if (!relDef) {
      throw new Error(`Unknown relation "${relName}" on table "${tableName}"`);
    }

    const nestedSelect = isRelationIncludeSpec(relSpec) ? relSpec.select : undefined;
    const nestedInclude = isRelationIncludeSpec(relSpec) ? relSpec.include : undefined;
    const targetCol = assertValidColumn(relDef.targetTable, relDef.targetKey);
    const localVal = record[relDef.localKey];

    includedKeys.add(relName);

    if (relDef.type === "many-to-one") {
      if (localVal === null || localVal === undefined) {
        record[relName] = null;
        continue;
      }
      const row = await adapter.get(
        `SELECT * FROM ${relDef.targetTable} WHERE ${targetCol} = ? LIMIT 1`,
        [toSqlParam(localVal, adapter.driver)]
      );
      if (!row) {
        record[relName] = null;
      } else {
        const camel = rowToCamel(row);
        const childIncluded = await hydrateRelations(
          adapter,
          relDef.targetTable,
          camel,
          nestedInclude
        );
        record[relName] = applySelect(camel, nestedSelect, childIncluded);
      }
    } else {
      if (localVal === null || localVal === undefined) {
        record[relName] = [];
        continue;
      }
      const rows = await adapter.all(
        `SELECT * FROM ${relDef.targetTable} WHERE ${targetCol} = ?`,
        [toSqlParam(localVal, adapter.driver)]
      );
      const hydratedChildren: CamelRecord[] = [];
      for (const row of rows) {
        const camel = rowToCamel(row);
        const childIncluded = await hydrateRelations(
          adapter,
          relDef.targetTable,
          camel,
          nestedInclude
        );
        hydratedChildren.push(applySelect(camel, nestedSelect, childIncluded));
      }
      record[relName] = hydratedChildren;
    }
  }

  return includedKeys;
}

async function hydrateRow(
  adapter: DbAdapter,
  tableName: TableName,
  row: SqlRow,
  select?: Record<string, boolean | undefined>,
  include?: IncludeMap
): Promise<CamelRecord> {
  const camel = rowToCamel(row);
  const includedKeys = await hydrateRelations(adapter, tableName, camel, include);
  return applySelect(camel, select, includedKeys);
}

// ---------------------------------------------------------------------------
// Generic Strictly-Typed Table Client
// ---------------------------------------------------------------------------

export interface TableClient<TRecord, TCreateInput extends object, TUpdateInput extends object> {
  findUnique<S extends SelectMap<TRecord> | undefined = undefined>(
    args?: FindOneArgs<TRecord, S>
  ): Promise<SelectedRecord<TRecord, S> | null>;
  findFirst<S extends SelectMap<TRecord> | undefined = undefined>(
    args?: FindOneArgs<TRecord, S>
  ): Promise<SelectedRecord<TRecord, S> | null>;
  findMany<S extends SelectMap<TRecord> | undefined = undefined>(
    args?: FindManyArgs<TRecord, S>
  ): Promise<SelectedRecord<TRecord, S>[]>;
  create(args: CreateArgs<TCreateInput>): Promise<TRecord>;
  upsert(args: UpsertArgs<TCreateInput, TUpdateInput>): Promise<TRecord>;
  update(args: UpdateArgs<TUpdateInput>): Promise<TRecord | null>;
  delete(args: DeleteArgs): Promise<{ count: number }>;
  count(args?: CountArgs): Promise<number>;
}

function createTableClient<
  TRecord extends { id: string },
  TCreateInput extends object,
  TUpdateInput extends object,
>(tableName: TableName): TableClient<TRecord, TCreateInput, TUpdateInput> {
  const idField = "id";

  async function findOne<S extends SelectMap<TRecord> | undefined = undefined>(
    args?: FindOneArgs<TRecord, S>
  ): Promise<SelectedRecord<TRecord, S> | null> {
    const adapter = await getAdapter();
    const compiled = compileWhere(tableName, args?.where, adapter.driver);
    const sql = `SELECT * FROM ${tableName}${
      compiled.sql ? ` WHERE ${compiled.sql}` : ""
    } LIMIT 1`;
    const row = await adapter.get(sql, compiled.params);
    if (!row) return null;
    const hydrated = await hydrateRow(
      adapter,
      tableName,
      row,
      args?.select as Record<string, boolean | undefined> | undefined,
      args?.include
    );
    return hydrated as unknown as SelectedRecord<TRecord, S>;
  }

  return {
    findUnique: findOne,
    findFirst: findOne,

    async findMany<S extends SelectMap<TRecord> | undefined = undefined>(
      args?: FindManyArgs<TRecord, S>
    ): Promise<SelectedRecord<TRecord, S>[]> {
      const adapter = await getAdapter();
      const compiled = compileWhere(tableName, args?.where, adapter.driver);
      const params: QueryParam[] = [...compiled.params];
      let sql = `SELECT * FROM ${tableName}`;
      if (compiled.sql) {
        sql += ` WHERE ${compiled.sql}`;
      }

      if (args?.orderBy) {
        const orderParts: string[] = [];
        for (const [key, dir] of Object.entries(args.orderBy)) {
          if (!dir) continue;
          const col = assertValidColumn(tableName, key);
          const normalizedDir = String(dir).toUpperCase();
          if (normalizedDir !== "ASC" && normalizedDir !== "DESC") {
            throw new Error(`Invalid order direction: ${String(dir)}`);
          }
          orderParts.push(`${col} ${normalizedDir}`);
        }
        if (orderParts.length > 0) {
          sql += ` ORDER BY ${orderParts.join(", ")}`;
        }
      }

      if (args?.take !== undefined) {
        const limit = Math.max(0, Math.floor(args.take));
        sql += " LIMIT ?";
        params.push(limit);
      } else if (args?.skip !== undefined && adapter.driver === "sqlite") {
        sql += " LIMIT -1";
      }

      if (args?.skip !== undefined) {
        const offset = Math.max(0, Math.floor(args.skip));
        sql += " OFFSET ?";
        params.push(offset);
      }

      const rows = await adapter.all(sql, params);
      const results: SelectedRecord<TRecord, S>[] = [];
      for (const row of rows) {
        const hydrated = await hydrateRow(
          adapter,
          tableName,
          row,
          args?.select as Record<string, boolean | undefined> | undefined,
          args?.include
        );
        results.push(hydrated as unknown as SelectedRecord<TRecord, S>);
      }
      return results;
    },

    async create(args: CreateArgs<TCreateInput>): Promise<TRecord> {
      const adapter = await getAdapter();
      const snakeData = dataToSnake(tableName, args.data, adapter.driver);
      // Preserve caller-supplied id if non-empty; otherwise generate a UUID.
      const providedId = snakeData[idField];
      const id =
        typeof providedId === "string" && providedId.trim().length > 0
          ? providedId
          : randomUUID();
      snakeData[idField] = id;

      const fields = Object.keys(snakeData);
      const values = Object.values(snakeData);
      const sql = `INSERT INTO ${tableName} (${fields.join(", ")}) VALUES (${fields
        .map(() => "?")
        .join(", ")})`;
      await adapter.run(sql, values);

      const inserted = await adapter.get(
        `SELECT * FROM ${tableName} WHERE ${idField} = ? LIMIT 1`,
        [id]
      );
      if (!inserted) {
        throw new Error(`Failed to read back inserted row from ${tableName}`);
      }
      return rowToCamel(inserted) as unknown as TRecord;
    },

    async upsert(args: UpsertArgs<TCreateInput, TUpdateInput>): Promise<TRecord> {
      const adapter = await getAdapter();
      const compiled = compileWhere(tableName, args.where, adapter.driver);
      const existing = compiled.sql
        ? await adapter.get(
            `SELECT * FROM ${tableName} WHERE ${compiled.sql} LIMIT 1`,
            compiled.params
          )
        : undefined;

      if (existing) {
        const snakeUpdate = dataToSnake(tableName, args.update, adapter.driver);
        const updateFields = Object.keys(snakeUpdate);
        const existingId = existing[idField];
        if (updateFields.length > 0 && existingId !== undefined) {
          const setClause = updateFields.map((f) => `${f} = ?`).join(", ");
          await adapter.run(
            `UPDATE ${tableName} SET ${setClause} WHERE ${idField} = ?`,
            [...Object.values(snakeUpdate), toSqlParam(existingId, adapter.driver)]
          );
        }
        const refreshed = await adapter.get(
          `SELECT * FROM ${tableName} WHERE ${idField} = ? LIMIT 1`,
          [toSqlParam(existingId, adapter.driver)]
        );
        return rowToCamel(refreshed ?? existing) as unknown as TRecord;
      }

      const snakeCreate = dataToSnake(tableName, args.create, adapter.driver);
      const providedId = snakeCreate[idField];
      const id =
        typeof providedId === "string" && providedId.trim().length > 0
          ? providedId
          : randomUUID();
      snakeCreate[idField] = id;

      const fields = Object.keys(snakeCreate);
      const values = Object.values(snakeCreate);
      const sql = `INSERT INTO ${tableName} (${fields.join(", ")}) VALUES (${fields
        .map(() => "?")
        .join(", ")})`;
      await adapter.run(sql, values);

      const inserted = await adapter.get(
        `SELECT * FROM ${tableName} WHERE ${idField} = ? LIMIT 1`,
        [id]
      );
      if (!inserted) {
        throw new Error(`Failed to read back upserted row from ${tableName}`);
      }
      return rowToCamel(inserted) as unknown as TRecord;
    },

    async update(args: UpdateArgs<TUpdateInput>): Promise<TRecord | null> {
      const adapter = await getAdapter();
      const compiled = compileWhere(tableName, args.where, adapter.driver);
      if (!compiled.sql) {
        throw new Error(`update() on "${tableName}" requires a non-empty where clause`);
      }

      const snakeData = dataToSnake(tableName, args.data, adapter.driver);
      const updateFields = Object.keys(snakeData);
      if (updateFields.length > 0) {
        const setClause = updateFields.map((f) => `${f} = ?`).join(", ");
        const sql = `UPDATE ${tableName} SET ${setClause} WHERE ${compiled.sql}`;
        await adapter.run(sql, [...Object.values(snakeData), ...compiled.params]);
      }

      const row = await adapter.get(
        `SELECT * FROM ${tableName} WHERE ${compiled.sql} LIMIT 1`,
        compiled.params
      );
      if (!row) return null;
      return rowToCamel(row) as unknown as TRecord;
    },

    async delete(args: DeleteArgs): Promise<{ count: number }> {
      const adapter = await getAdapter();
      const compiled = compileWhere(tableName, args.where, adapter.driver);
      if (!compiled.sql) {
        throw new Error(`delete() on "${tableName}" requires a non-empty where clause`);
      }
      const res = await adapter.run(
        `DELETE FROM ${tableName} WHERE ${compiled.sql}`,
        compiled.params
      );
      return { count: res.changes };
    },

    async count(args?: CountArgs): Promise<number> {
      const adapter = await getAdapter();
      const compiled = compileWhere(tableName, args?.where, adapter.driver);
      const sql = `SELECT COUNT(*) as c FROM ${tableName}${
        compiled.sql ? ` WHERE ${compiled.sql}` : ""
      }`;
      const row = await adapter.get(sql, compiled.params);
      return row && row.c !== undefined && row.c !== null ? Number(row.c) : 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Create / Update Input Types per Model
// ---------------------------------------------------------------------------

export interface UserCreateInput {
  id?: string;
  username: string;
  email?: string | null;
  passwordHash?: string | null;
  profileImage?: string | null;
  isGuest?: boolean;
}

export type UserUpdateInput = Partial<UserCreateInput>;

export interface RoomCreateInput {
  id?: string;
  roomCode: string;
  hostId: string;
  roomName: string;
  maxPlayers?: number;
  status?: string;
  passwordHash?: string | null;
  roundCount?: number;
  targetPoints?: number;
  gameMode?: string;
  entryPoints?: number;
}

export type RoomUpdateInput = Partial<RoomCreateInput>;

export interface RoomPlayerCreateInput {
  id?: string;
  roomId: string;
  userId: string;
  seatNumber: number;
  isReady?: boolean;
  connectionStatus?: string;
}

export type RoomPlayerUpdateInput = Partial<RoomPlayerCreateInput>;

export interface GameCreateInput {
  id?: string;
  roomId: string;
  gameStatus?: string;
  roundNumber?: number;
  currentTurnPlayerId?: string | null;
  wildJokerCard?: string | null;
  completedAt?: string | null;
}

export type GameUpdateInput = Partial<GameCreateInput>;

export interface GameActionCreateInput {
  id?: string;
  gameId: string;
  playerId: string;
  actionType: string;
  actionData?: string | null;
}

export type GameActionUpdateInput = Partial<GameActionCreateInput>;

export interface GameResultCreateInput {
  id?: string;
  gameId: string;
  playerId: string;
  points?: number;
  rank?: number;
  isWinner?: boolean;
  hasDropped?: boolean;
  scoreDetail?: string | null;
}

export type GameResultUpdateInput = Partial<GameResultCreateInput>;

export interface FriendCreateInput {
  id?: string;
  senderId: string;
  receiverId: string;
  status?: string;
}

export type FriendUpdateInput = Partial<FriendCreateInput>;

export interface FriendshipCreateInput {
  id?: string;
  requesterId: string;
  addresseeId: string;
  status?: "PENDING" | "ACCEPTED";
  createdAt?: string;
  updatedAt?: string;
}

export type FriendshipUpdateInput = Partial<FriendshipCreateInput>;

export interface MatchCreateInput {
  id?: string;
  roomCode: string;
  gameMode?: string;
  targetPoints?: number;
  winnerId?: string | null;
  roundsPlayed?: number;
  durationSeconds?: number;
  createdAt?: string;
}

export type MatchUpdateInput = Partial<MatchCreateInput>;

export interface MatchParticipantCreateInput {
  id?: string;
  matchId: string;
  userId: string;
  username: string;
  finalScore?: number;
  placement?: number;
  isWinner?: boolean;
  dropsCount?: number;
  falseShowsCount?: number;
  createdAt?: string;
}

export type MatchParticipantUpdateInput = Partial<MatchParticipantCreateInput>;

// ---------------------------------------------------------------------------
// Exported Prisma-Compatible Strictly-Typed Client
// ---------------------------------------------------------------------------

export const prisma = {
  user: createTableClient<UserRecord, UserCreateInput, UserUpdateInput>("users"),
  room: createTableClient<RoomRecord, RoomCreateInput, RoomUpdateInput>("rooms"),
  roomPlayer: createTableClient<RoomPlayerRecord, RoomPlayerCreateInput, RoomPlayerUpdateInput>(
    "room_players"
  ),
  game: createTableClient<GameRecord, GameCreateInput, GameUpdateInput>("games"),
  gameResult: createTableClient<GameResultRecord, GameResultCreateInput, GameResultUpdateInput>(
    "game_results"
  ),
  friend: createTableClient<FriendRecord, FriendCreateInput, FriendUpdateInput>("friends"),
  friendship: createTableClient<
    FriendshipRecord,
    FriendshipCreateInput,
    FriendshipUpdateInput
  >("friendships"),
  gameAction: createTableClient<GameActionRecord, GameActionCreateInput, GameActionUpdateInput>(
    "game_actions"
  ),
  match: createTableClient<MatchRecord, MatchCreateInput, MatchUpdateInput>("matches"),
  matchParticipant: createTableClient<
    MatchParticipantRecord,
    MatchParticipantCreateInput,
    MatchParticipantUpdateInput
  >("match_participants"),
  $queryRaw: async (sql: string, params: QueryParam[] = []): Promise<CamelRecord[]> => {
    const adapter = await getAdapter();
    const rows = await adapter.all(sql, params);
    return rows.map((row) => rowToCamel(row));
  },
  $driver: (): DatabaseDriver => getDatabaseDriver(),
  $disconnect: async (): Promise<void> => {
    const adapter = activeAdapter;
    activeAdapter = null;
    activeUrl = null;
    adapterInitPromise = null;
    if (adapter) {
      await adapter.close();
    }
  },
  $connect: async (): Promise<DatabaseDriver> => {
    const adapter = await getAdapter();
    return adapter.driver;
  },
};
