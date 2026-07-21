import { getAdAccount, AdAccount, Campaign, AdSet, Ad } from '../metaAdsClient';

/**
 * List campaigns and insights for a given Ad Account.
 */
export async function listMetaCampaigns(options: any = {}) {
    try {
        const account = getAdAccount(options.adAccountId);
        
        const fields = options.fields || [
            'campaign_id',
            'campaign_name',
            'spend',
            'impressions',
            'clicks',
            'cpc',
            'cpm',
            'ctr',
            'actions',
            'action_values',
            'cost_per_action_type'
        ];

        const params: any = {
            level: 'campaign',
            limit: 100
        };

        if (options.date_preset) {
            params.date_preset = options.date_preset;
        } else if (options.time_range) {
            params.time_range = options.time_range; // {since: 'YYYY-MM-DD', until: 'YYYY-MM-DD'}
        } else {
            params.date_preset = 'last_30d'; // Default
        }

        if (options.breakdowns && options.breakdowns.length > 0) {
            params.breakdowns = options.breakdowns;
        }

        const insights = await account.getInsights(fields, params);
        
        return insights.map((data: any) => {
            // Helper parsing for purchases
            let purchases = 0;
            let purchase_value = 0;
            
            if (data.actions) {
                const purchaseAction = data.actions.find((a: any) => a.action_type === 'purchase');
                if (purchaseAction) purchases = parseInt(purchaseAction.value, 10);
            }
            if (data.action_values) {
                const purchaseValue = data.action_values.find((a: any) => a.action_type === 'purchase');
                if (purchaseValue) purchase_value = parseFloat(purchaseValue.value);
            }

            return {
                ...data, // includes everything returned by Meta
                purchases,
                purchase_value
            };
        });
    } catch (error: any) {
        throw new Error(`Failed to get Meta insights: ${error.message}`);
    }
}

/**
 * Generic Mutate tool for Meta Ads.
 * @param objectType 'campaign', 'adset', or 'ad'
 * @param operation 'create', 'update', or 'delete'
 * @param data The payload data (for create/update). If updating/deleting, must include 'id'.
 */
export async function mutateMetaAds(objectType: string, operation: string, data: any, adAccountId?: string) {
    try {
        const account = getAdAccount(adAccountId);
        let result;

        if (operation === 'create') {
            if (objectType === 'campaign') {
                result = await account.createCampaign([], data);
            } else if (objectType === 'adset') {
                result = await account.createAdSet([], data);
            } else if (objectType === 'ad') {
                result = await account.createAd([], data);
            } else {
                throw new Error("Invalid objectType for create. Use campaign, adset, or ad.");
            }
        } 
        else if (operation === 'update') {
            if (!data.id) throw new Error("ID is required for update operation.");
            
            if (objectType === 'campaign') {
                result = await (new Campaign(data.id, data)).update();
            } else if (objectType === 'adset') {
                result = await (new AdSet(data.id, data)).update();
            } else if (objectType === 'ad') {
                result = await (new Ad(data.id, data)).update();
            } else {
                throw new Error("Invalid objectType for update.");
            }
        }
        else if (operation === 'delete') {
            if (!data.id) throw new Error("ID is required for delete operation.");
            
            if (objectType === 'campaign') {
                result = await (new Campaign(data.id)).delete();
            } else if (objectType === 'adset') {
                result = await (new AdSet(data.id)).delete();
            } else if (objectType === 'ad') {
                result = await (new Ad(data.id)).delete();
            } else {
                throw new Error("Invalid objectType for delete.");
            }
        } else {
            throw new Error("Invalid operation. Use create, update, or delete.");
        }

        return { success: true, result };
    } catch (error: any) {
        throw new Error(`Failed to mutate Meta Ads: ${error.message}`);
    }
}
