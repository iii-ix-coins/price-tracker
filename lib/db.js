'use strict';
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

class PriceDatabase {
    constructor(dbPath) {
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        this.db = new Database(dbPath);
        this.initTable();
    }

    initTable() {
        this.db.prepare(`
            CREATE TABLE IF NOT EXISTS prices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                timestamp_ms INTEGER NOT NULL,
                price_usd REAL NOT NULL,
                provider TEXT NOT NULL,
                changes TEXT
            )
        `).run();

        this.db.prepare(`
            CREATE INDEX IF NOT EXISTS idx_timestamp_ms ON prices(timestamp_ms)
        `).run();
    }

    insertRecord(record) {
        const timestampMs = new Date(record.timestamp).getTime();
        const stmt = this.db.prepare(`
            INSERT INTO prices (timestamp, timestamp_ms, price_usd, provider, changes)
            VALUES (?, ?, ?, ?, ?)
        `);
        stmt.run(
            record.timestamp,
            timestampMs,
            record.priceUsd,
            record.provider,
            JSON.stringify(record.changes || {})
        );
    }

    findClosestRecord(targetTimeMs, maxDiffMs) {
        const minTime = targetTimeMs - maxDiffMs;
        const maxTime = targetTimeMs + maxDiffMs;

        // فقط در محدوده مجاز (تلرانس) جستجو می‌کند
        const stmt = this.db.prepare(`
            SELECT timestamp, price_usd, provider, changes,
                   ABS(timestamp_ms - ?) as diff
            FROM prices
            WHERE timestamp_ms BETWEEN ? AND ?
            ORDER BY diff ASC
            LIMIT 1
        `);

        const row = stmt.get(targetTimeMs, minTime, maxTime);
        if (!row) return null; // اگر در این بازه رکوردی نبود، با افتخار null برمی‌گرداند!

        return {
            timestamp: row.timestamp,
            priceUsd: row.price_usd,
            provider: row.provider,
            changes: JSON.parse(row.changes || '{}')
        };
    }

    cleanOldRecords(maxDays = 15) {
        const cutoffTimeMs = Date.now() - (maxDays * 24 * 60 * 60 * 1000);
        const stmt = this.db.prepare(`DELETE FROM prices WHERE timestamp_ms < ?`);
        stmt.run(cutoffTimeMs);
    }

    close() {
        this.db.close();
    }
}

module.exports = PriceDatabase;