// The few Cloudflare types the sync Worker uses, declared here so the project does not need the full Workers type package.

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface SyncEnv {
  DB: D1Database;
  /** https://<team>.cloudflareaccess.com */
  TEAM_DOMAIN?: string;
  /** The Access application's audience tag. */
  POLICY_AUD?: string;
  /** Local development only: skip the Access check. */
  ALLOW_UNAUTHENTICATED?: string;
}

/** The few R2 calls the backup uses (the full type package is not a dependency). */
export interface R2Bucket {
  put(key: string, value: string, options?: { onlyIf: { etagDoesNotMatch: string } }): Promise<unknown>;
  get(key: string): Promise<{ text(): Promise<string> } | null>;
  list(options?: { prefix?: string }): Promise<{ objects: Array<{ key: string; size: number; uploaded: Date | string }> }>;
  delete(keys: string | string[]): Promise<void>;
}

export interface BackupEnv extends SyncEnv {
  /** The R2 bucket the database is backed up to. Without it nothing is backed up. */
  BACKUP?: R2Bucket;
}
