/**
 * Hermetic D1-compatible adapter backed by `node:sqlite`.
 *
 * Implements the subset of the Cloudflare D1 surface used by SCT:
 *   prepare / bind / first / all / run / batch / exec
 *
 * Each test suite creates its own in-memory database, so tests never touch
 * `.wrangler` and never share state.
 */
import { DatabaseSync, type StatementSync } from 'node:sqlite'

export interface SqliteD1Result<T = unknown> {
    results: T[]
    success: boolean
    meta: {
        changes: number
        last_row_id: number | string
        duration?: number
    }
}

export interface SqliteD1ExecResult {
    count: number
    duration: number
}

/** Cloudflare D1 limit on bound parameters per statement. */
export const D1_MAX_BOUND_PARAMETERS = 100

class SqliteD1Statement {
    db: DatabaseSync
    sql: string
    params: unknown[]

    constructor(db: DatabaseSync, sql: string, params: unknown[] = []) {
        this.db = db
        this.sql = sql
        this.params = params
    }

    bind(...values: unknown[]): SqliteD1Statement {
        // Real D1 rejects more than 100 bound parameters per query; mirror it so
        // tests catch `IN (?, ?, …)` lists that grow with the data.
        if (values.length > D1_MAX_BOUND_PARAMETERS) {
            throw new Error(`D1_ERROR: too many SQL variables (${values.length} > ${D1_MAX_BOUND_PARAMETERS}): SQLITE_ERROR`)
        }
        return new SqliteD1Statement(this.db, this.sql, values)
    }

    normalizeParams(): unknown[] {
        // D1/SQLite booleans arrive as 0/1; node:sqlite accepts numbers directly.
        return this.params.map((p) => {
            if (typeof p === 'boolean') return p ? 1 : 0
            if (p === undefined) return null
            return p
        })
    }

    rawStatement(): StatementSync {
        return this.db.prepare(this.sql)
    }

    async first<T = unknown>(colName?: string): Promise<T | null> {
        const stmt = this.rawStatement()
        const params = this.normalizeParams()
        const row = stmt.get(...(params as never[])) as Record<string, unknown> | undefined
        if (row === undefined) return null
        if (colName) return (row[colName] ?? null) as T
        return row as T
    }

    async all<T = unknown>(): Promise<SqliteD1Result<T>> {
        const stmt = this.rawStatement()
        const params = this.normalizeParams()
        const rows = stmt.all(...(params as never[])) as unknown as T[]
        return {
            results: rows ?? [],
            success: true,
            meta: { changes: rows?.length ?? 0, last_row_id: 0 },
        }
    }

    async run<T = unknown>(): Promise<SqliteD1Result<T>> {
        const stmt = this.rawStatement()
        const params = this.normalizeParams()
        const info = stmt.run(...(params as never[]))
        return {
            results: [],
            success: true,
            meta: {
                changes: Number(info.changes ?? 0),
                last_row_id: Number(info.lastInsertRowid ?? 0),
            },
        }
    }
}

export class SqliteD1 {
    db: DatabaseSync

    constructor(path = ':memory:') {
        this.db = new DatabaseSync(path)
        // Enforce referential integrity so cascade tests behave like production D1.
        this.db.exec('PRAGMA foreign_keys = ON')
    }

    prepare(query: string): SqliteD1Statement {
        return new SqliteD1Statement(this.db, query)
    }

    async batch<T = unknown>(statements: SqliteD1Statement[]): Promise<SqliteD1Result<T>[]> {
        const results: SqliteD1Result<T>[] = []
        this.db.exec('BEGIN')
        try {
            for (const stmt of statements) {
                // eslint-disable-next-line no-await-in-loop
                results.push((await stmt.run()) as SqliteD1Result<T>)
            }
            this.db.exec('COMMIT')
        } catch (err) {
            this.db.exec('ROLLBACK')
            throw err
        }
        return results
    }

    async exec(query: string): Promise<SqliteD1ExecResult> {
        const started = performance.now()
        this.db.exec(query)
        return { count: -1, duration: performance.now() - started }
    }

    /** Test-only helper: run a raw query and return all rows. */
    queryAll<T = unknown>(sql: string, ...params: unknown[]): T[] {
        const stmt = this.db.prepare(sql)
        return stmt.all(...(params as never[])) as unknown as T[]
    }

    /** Test-only helper: run a raw query and return the first row. */
    queryFirst<T = unknown>(sql: string, ...params: unknown[]): T | null {
        const stmt = this.db.prepare(sql)
        const row = stmt.get(...(params as never[])) as Record<string, unknown> | undefined
        return row ? (row as T) : null
    }

    /** Test-only helper: execute a raw statement (INSERT/UPDATE/DELETE). */
    queryRun(sql: string, ...params: unknown[]): void {
        const stmt = this.db.prepare(sql)
        stmt.run(...(params as never[]))
    }

    close(): void {
        this.db.close()
    }
}