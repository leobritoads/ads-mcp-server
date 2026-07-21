// @ts-ignore
const bizSdk = require('facebook-nodejs-business-sdk');
import dotenv from 'dotenv';

dotenv.config();

/**
 * Initializes the Meta Graph API with the System User Access Token.
 */
export function initMetaApi() {
    const accessToken = process.env.META_ACCESS_TOKEN;
    if (!accessToken) {
        throw new Error("META_ACCESS_TOKEN is not defined in .env");
    }
    
    bizSdk.FacebookAdsApi.init(accessToken);
}

/**
 * Returns an AdAccount object authenticated to perform API calls.
 * @param targetAdAccountId (Optional) The specific ad account ID to use. Falls back to .env
 */
export function getAdAccount(targetAdAccountId?: string) {
    initMetaApi();
    
    const adAccountId = targetAdAccountId || process.env.META_AD_ACCOUNT_ID;
    
    if (!adAccountId) {
        throw new Error("Meta Ad Account ID not provided and META_AD_ACCOUNT_ID is missing from .env");
    }

    const formattedId = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
    return new bizSdk.AdAccount(formattedId);
}

// Re-export common classes for usage in tools
export const AdAccount = bizSdk.AdAccount;
export const Campaign = bizSdk.Campaign;
export const AdSet = bizSdk.AdSet;
export const Ad = bizSdk.Ad;
