'use strict';

const { config, validateConfig } = require('./config');
const { sleep } = require('./lib/utils');
const PriceDatabase = require('./lib/db');
const PriceAnalyzer = require('./lib/priceAnalyzer');

const PriceEngineFactory = require('./lib/PriceEngine/PriceEngineFactory');
const PriceRequest = require('./lib/PriceEngine/models/PriceRequest');

async function main() {
  validateConfig();

  const priceEngine = PriceEngineFactory.create(config.priceEngineConfig);
  const db = new PriceDatabase(config.dbFile);
  const priceAnalyzer = new PriceAnalyzer(db);

  const request = new PriceRequest({
    mintAddress: config.mintAddress,
    allowCache: false
  });

  console.log(`[PriceTracker] Started with SQLite. Fetching price every ${config.intervalMs}ms...`);
  console.log(`[PriceTracker] Target Token: ${config.mintAddress}`);
  console.log(`-----------------------------------------------------`);

  let tickCount = 0;

  while (true) {
    const startedAt = Date.now();

    try {
      const snapshot = await priceEngine.getPrice(request);

      // محاسبه تغییرات از روی دیتابیس
      const changes = priceAnalyzer.calculateChanges(snapshot);

      const recordToSave = {
        timestamp: snapshot.timestamp,
        priceUsd: snapshot.priceUsd,
        provider: snapshot.provider,
        changes
      };

      // ذخیره رکورد در دیتابیس
      db.insertRecord(recordToSave);

      // هر ۱۰۰ تیک یک‌بار، رکوردهای قدیمی‌تر از ۱۵ روز را پاک کن تا دیتابیس سبک بماند
      tickCount++;
      if (tickCount >= 100) {
        db.cleanOldRecords(15);
        tickCount = 0;
      }

      // نمایش در داشبورد کنسول
      console.clear();
      console.log(`=== [Live Price Dashboard (SQLite)] ===`);
      console.log(`Time:      ${recordToSave.timestamp}`);
      console.log(`Price USD: $${recordToSave.priceUsd.toFixed(12)}`);
      console.log(`Provider:  ${recordToSave.provider}`);
      console.log(`--------------------------------------------------`);
      console.log(`[Price Changes Report]:`);

      const labels = {
        '1m': '1 minute changes',
        '5m': '5 minute changes',
        '30m': '30 minute changes',
        '1h': '1 hour changes',
        '6h': '6 hour changes',
        '12h': '12 hour changes',
        '24h': '1 day changes (24 hours)',
        '7d': '7 day changes (7*24 hours)',
        '30d': '1 month changes (30*24 hours)',
        '180d': '6 month changes (180*24 hours)',
        '365d': '1 year changes (365*24 hours)'
      };

      for (const [code, label] of Object.entries(labels)) {
        const val = recordToSave.changes[code];
        const displayVal = val !== null ? `${val >= 0 ? '+' : ''}${val}%` : 'null';
        console.log(` - ${label.padEnd(32)}: ${displayVal}`);
      }
      console.log(`--------------------------------------------------`);

    } catch (error) {
      console.warn(`[Warning] Skipped tick due to provider error:`, error.message || error);
    }

    const elapsed = Date.now() - startedAt;
    const waitTime = Math.max(config.intervalMs - elapsed, 0);
    await sleep(waitTime);
  }
}

main().catch(err => {
  console.error('[Fatal]', err);
  process.exit(1);
});