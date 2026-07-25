'use strict';
const axios = require('axios');
const IPriceProvider =
    require('../interfaces/IPriceProvider');
const PriceSnapshot =
    require('../models/PriceSnapshot');
const {
    PRICE_SOURCE,
    CONFIDENCE,
    CURRENCY
} = require('../constants');
const InvalidPriceError =
    require('../errors/InvalidPriceError');
const ProviderTimeoutError =
    require('../errors/ProviderTimeoutError');
const ProviderUnavailableError =
    require('../errors/ProviderUnavailableError');
const RateLimitError =
    require('../errors/RateLimitError');
class BaseProvider extends IPriceProvider {
    constructor(
        providerConfig,
        engineConfig
    ) {
        super(providerConfig);
        this.engineConfig =
            engineConfig;
        this.client =
            axios.create(
                this.buildAxiosConfig()
            );
    }
    buildHeaders() {
        return {};
    }
    supportsCurrency(currency) {
        return currency === CURRENCY.USD;
    }
    supports(request) {
        return (
            request &&
            typeof request.mintAddress === 'string' &&
            request.mintAddress.length > 0 &&
            this.supportsCurrency(request.vsCurrency)
        );
    }
    buildRequest() {
        throw new Error(
            'buildRequest() must be implemented.'
        );
    }
    parseResponse() {
        throw new Error(
            'parseResponse() must be implemented.'
        );
    }
    validateResponse() {
        throw new Error(
            'validateResponse() must be implemented.'
        );
    }
    mapSnapshot() {
        throw new Error(
            'mapSnapshot() must be implemented.'
        );
    }
    buildAxiosConfig() {
        return {
            baseURL:
                this.config.api,
            timeout:
                this.engineConfig.timeoutMs,
            headers:
                this.buildHeaders(),
            validateStatus:
                status =>
                    status >= 200 &&
                    status < 300
        };
    }
    logRequest(requestConfig) {
        // Hook
        // بعداً Logger اینجا قرار می‌گیرد.
    }
    logResponse(response) {
        // Hook
        // بعداً Logger اینجا قرار می‌گیرد.
    }
    logError(error) {
        // Hook
        // بعداً Logger اینجا قرار می‌گیرد.
    }

    validatePrice(priceUsd) {
        if (!Number.isFinite(priceUsd)) {
            throw new InvalidPriceError(
                'Price is not finite.'
            );
        }
        if (priceUsd <= 0) {
            throw new InvalidPriceError(
                'Price must be greater than zero.'
            );
        }
    }
    calculateConfidence() {
        return CONFIDENCE.HIGH;
    }
    createSnapshot({
        mintAddress,
        provider,
        priceUsd,
        liquidityUsd = 0,
        amount = 1,
        confidence,
        source = PRICE_SOURCE.API,
        currency = CURRENCY.USD,
        cached = false,
        success = true
    }) {
        return new PriceSnapshot({
            mintAddress,
            provider,
            source,
            priceUsd,
            liquidityUsd,
            amount,
            valueUsd:
                priceUsd * amount,
            confidence,
            cached,
            success,
            currency,
            timestamp:
                new Date().toISOString()
        });
    }
    handleAxiosError(error) {
        if (
            error.code === 'ECONNABORTED' ||
            error.code === 'ETIMEDOUT'
        ) {
            throw new ProviderTimeoutError();
        }
        if (
            error.response?.status === 429
        ) {
            throw new RateLimitError();
        }
        if (
            error instanceof InvalidPriceError
        ) {
            throw error;
        }
        throw new ProviderUnavailableError(
            error.message
        );
    }
    async healthCheck() {
        return true;
    }
    async destroy() {
        this.client = null;
    }
    async executeRequest(requestConfig) {
        let lastError;
        const retry =
            this.engineConfig.retry ?? {};
        const attempts =
            (retry.count ?? 0) + 1;
        const delayMs =
            retry.delayMs ?? 0;
        for (
            let attempt = 1;
            attempt <= attempts;
            attempt++
        ) {
            try {
                this.logRequest(requestConfig);
                const response =
                    await this.client.request(requestConfig);
                this.logResponse(response);
                return response;
            }
            catch (error) {
                lastError = error;
                this.logError(error);
                if (
                    attempt < attempts
                ) {
                    await new Promise(
                        resolve =>
                            setTimeout(
                                resolve,
                                delayMs
                            )
                    );
                    continue;
                }
            }
        }
        this.handleAxiosError(lastError);
    }
}
module.exports = BaseProvider;