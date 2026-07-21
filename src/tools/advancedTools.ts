import { getCustomer } from '../googleAdsClient';

/**
 * Execute a raw GAQL (Google Ads Query Language) query.
 * This gives the LLM full read access to any metric or resource in the account.
 */
export async function queryGoogleAds(query: string, customerId?: string) {
    try {
        const customer = getCustomer(customerId);
        const results = await customer.query(query);
        return results;
    } catch (error: any) {
        throw new Error(`Failed to execute GAQL query: ${error.message}`);
    }
}

/**
 * Generic Mutate tool.
 * Allows the LLM to perform any CREATE, UPDATE, or REMOVE operation on any Google Ads service.
 * Examples of services: 'campaigns', 'adGroups', 'adGroupAds', 'adGroupCriteria', 'campaignBudgets'.
 */
export async function mutateGoogleAds(serviceName: string, operations: any[], customerId?: string) {
    try {
        const customer = getCustomer(customerId);
        const service = (customer as any)[serviceName];
        if (!service) {
            throw new Error(`Service '${serviceName}' not found on Google Ads Customer object.`);
        }
        
        const results: any = {};
        
        for (const op of operations) {
            if (op.create && service.create) {
                results.create = await service.create(op.create);
            }
            if (op.update && service.update) {
                results.update = await service.update(op.update);
            }
            if (op.remove && service.remove) {
                results.remove = await service.remove(op.remove);
            }
        }
        
        return { success: true, results };
    } catch (error: any) {
        throw new Error(`Failed to mutate Google Ads on service ${serviceName}: ${error.message}`);
    }
}

/**
 * Helper to add a keyword to a specific AdGroup.
 */
export async function addKeyword(adGroupId: string, keywordText: string, matchType: 'EXACT' | 'PHRASE' | 'BROAD', customerId?: string) {
    try {
        const customer = getCustomer(customerId);
        // Ensure the ad_group path matches the correct customer ID
        const targetId = customerId || process.env.GOOGLE_ADS_CUSTOMER_ID;
        const result = await customer.adGroupCriteria.create([{
            ad_group: `customers/${targetId}/adGroups/${adGroupId}`,
            status: 'ENABLED' as any,
            keyword: {
                text: keywordText,
                match_type: matchType as any
            }
        }]);
        return { success: true, result };
    } catch (error: any) {
        throw new Error(`Failed to add keyword: ${error.message}`);
    }
}
