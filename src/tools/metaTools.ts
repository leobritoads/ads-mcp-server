import { getAdAccount, AdAccount, Campaign, AdSet, Ad } from '../metaAdsClient';

/**
 * List campaigns and basic insights for a given Ad Account.
 */
export async function listMetaCampaigns(adAccountId?: string) {
    try {
        const account = getAdAccount(adAccountId);
        
        // Fetch campaigns with basic fields
        const campaigns = await account.getCampaigns([
            'id', 'name', 'status', 'objective'
        ], { limit: 50 });

        const formatted = [];
        
        for (const campaign of campaigns) {
            // Get insights for the last 30 days as a quick overview
            const insights = await campaign.getInsights(['impressions', 'clicks', 'spend', 'actions', 'action_values'], { date_preset: 'last_30d' });
            
            let spend = 0;
            let clicks = 0;
            let impressions = 0;
            let conversions = 0;

            if (insights && insights.length > 0) {
                const data = insights[0];
                spend = parseFloat(data.spend) || 0;
                clicks = parseInt(data.clicks, 10) || 0;
                impressions = parseInt(data.impressions, 10) || 0;
                
                // Meta returns actions as an array of objects
                const purchaseAction = data.actions?.find((a: any) => a.action_type === 'purchase');
                if (purchaseAction) conversions = parseInt(purchaseAction.value, 10);
            }

            formatted.push({
                id: campaign.id,
                name: campaign.name,
                status: campaign.status,
                objective: campaign.objective,
                spend: spend.toFixed(2),
                clicks,
                impressions,
                purchases_last_30d: conversions
            });
        }

        return formatted;
    } catch (error: any) {
        throw new Error(`Failed to list Meta campaigns: ${error.message}`);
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
