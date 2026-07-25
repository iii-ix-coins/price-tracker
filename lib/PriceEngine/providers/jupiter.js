'use strict';
const BaseProvider = require('./BaseProvider');
const { PROVIDERS, API_PATHS } = require('../constants');
const InvalidPriceError = require('../errors/InvalidPriceError');
const RateLimitError = require('../errors/RateLimitError');

class JupiterProvider extends BaseProvider {
    constructor(providerConfig, engineConfig) {
        super(providerConfig, engineConfig);

        // ساخت لیست پایگاه‌های درخواست (هم عمومی و هم با کلیدهای اختصاصی)
        this.endpoints = [];

        // افزودن نسخه عمومی رایگان به عنوان یکی از گزینه‌های چرخش
        if (this.config.publicApi) {
            this.endpoints.push({
                url: this.config.publicApi,
                headers: {}
            });
        }

        // افزودن کلیدهای اختصاصی به همراه هدر احراز هویت (در صورت وجود)
        if (Array.isArray(this.config.apiKeys)) {
            for (const key of this.config.apiKeys) {
                // اگر ساختار ژوپیتر به صورت Bearer یا X-API-Key باشد، اینجا تنظیم می‌شود. 
                // برای APIهای سبک ژوپیتر که ممکن است کلید را در هدر یا کوئری بخواهند:
                this.endpoints.push({
                    url: this.config.publicApi, // یا دامنه اختصاصی در صورت وجود
                    headers: {
                        'Authorization': `Bearer ${key}`
                    }
                });
            }
        }

        if (this.endpoints.length === 0) {
            this.endpoints.push({ url: 'https://lite-api.jup.ag', headers: {} });
        }

        this.currentIndex = 0;
    }

    getName() {
        return PROVIDERS.JUPITER;
    }

    isEnabled() {
        return this.config.enabled;
    }

    // دریافت اندپوینت بعدی در چرخه (Round-Robin)
    getNextEndpoint() {
        const endpoint = this.endpoints[this.currentIndex];
        this.currentIndex = (this.currentIndex + 1) % this.endpoints.length;
        return endpoint;
    }

    buildRequest(request) {
        const endpoint = this.getNextEndpoint();
        const params = new URLSearchParams({
            ids: request.mintAddress
        });

        return {
            method: 'GET',
            baseURL: endpoint.url,
            url: `${API_PATHS.JUPITER_PRICE}?${params}`,
            headers: endpoint.headers
        };
    }

    parseResponse(response) {
        return (
            response.data?.data ??
            response.data
        );
    }

    validateResponse(data) {
        if (!data) {
            throw new InvalidPriceError('Price not found.');
        }
    }

    mapSnapshot(request, data) {
        const priceUsd = Number(data.usdPrice ?? data.price);
        const liquidityUsd = Number(data.liquidity ?? 0);
        this.validatePrice(priceUsd);

        return this.createSnapshot({
            mintAddress: request.mintAddress,
            provider: this.getName(),
            priceUsd,
            liquidityUsd,
            amount: request.amount,
            confidence: this.calculateConfidence(data)
        });
    }

    async getPrice(request) {
        const requestConfig = this.buildRequest(request);
        const response = await this.executeRequest(requestConfig);
        const rawData = this.parseResponse(response);

        // چون پاسخ ژوپیتر به صورت دیکشنری با کلیدِ mint است:
        const tokenData = rawData?.[request.mintAddress] || rawData;
        this.validateResponse(tokenData);

        return this.mapSnapshot(request, tokenData);
    }

    async healthCheck() {
        try {
            const request = { mintAddress: 'So11111111111111111111111111111111111111112', amount: 1 };
            await this.getPrice(request);
            return true;
        } catch {
            return false;
        }
    }
}

module.exports = JupiterProvider;