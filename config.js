'use strict';
require('dotenv').config();
const path = require('path');
const { PublicKey } = require('@solana/web3.js');

const rawJupiterKeys = process.env.JUPITER_API_KEYS || '';
const jupiterKeysArray = rawJupiterKeys.split(',').map(k => k.trim()).filter(Boolean);

const config = Object.freeze({
  mintAddress: process.env.MINT_ADDRESS || '',
  intervalMs: Number(process.env.INTERVAL_MS) || 1000,
  dbFile: path.join(__dirname, 'data', 'prices.db'), // تغییر به دیتابیس SQLite

  priceEngineConfig: Object.freeze({
    engine: {
      timeoutMs: Number(process.env.PRICE_TIMEOUT_MS) || 5000,
      retry: {
        count: Number(process.env.PRICE_RETRY_COUNT) || 2,
        delayMs: Number(process.env.PRICE_RETRY_DELAY_MS) || 300
      }
    },
    providers: {
      jupiter: {
        enabled: true,
        publicApi: process.env.JUPITER_API || 'https://lite-api.jup.ag',
        apiKeys: jupiterKeysArray
      },
      birdeye: { enabled: false },
      solanaTracker: { enabled: false }
    }
  })
});

function validateConfig() {
  if (!config.mintAddress) {
    throw new Error('MINT_ADDRESS is missing in .env file.');
  }
  try {
    new PublicKey(config.mintAddress);
  } catch {
    throw new Error('MINT_ADDRESS is not a valid Solana public key.');
  }
  return config;
}

module.exports = { config, validateConfig };