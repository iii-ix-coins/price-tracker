'use strict';

const ProviderRegistry = require('./ProviderRegistry');
const PriceEngine = require('./PriceEngine');
const JupiterProvider = require('./providers/jupiter');

class PriceEngineFactory {
    static create(config) {
        if (!config) {
            throw new TypeError('config is required.');
        }
        const registry = new ProviderRegistry();
        const engineConfig = config.engine ?? {};

        // ثبت فقط ارائه‌دهنده ژوپیتر در این مینی‌پروژه سبک
        registry.register(
            new JupiterProvider(
                config.providers.jupiter,
                engineConfig
            )
        );

        return new PriceEngine(registry);
    }
}

module.exports = PriceEngineFactory;