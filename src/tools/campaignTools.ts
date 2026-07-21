import { getCustomer } from '../googleAdsClient';

export async function listCampaigns(customerId?: string) {
    try {
        const customer = getCustomer(customerId);
        // The attributes in google-ads-api might be strongly typed. We bypass with 'any' for now to ensure compile.
        const campaigns = await customer.report({
            entity: 'campaign',
            attributes: [
                'campaign.id',
                'campaign.name',
                'campaign.status',
                'metrics.impressions',
                'metrics.clicks',
                'metrics.cost_micros',
                'metrics.conversions',
                'metrics.conversions_value',
                'metrics.ctr',
                'metrics.average_cpc'
            ] as any,
            limit: 50,
        });

        return campaigns.map((c: any) => ({
            id: c.campaign?.id,
            name: c.campaign?.name,
            status: c.campaign?.status,
            impressions: c.metrics?.impressions || 0,
            clicks: c.metrics?.clicks || 0,
            cost: c.metrics?.cost_micros ? (c.metrics.cost_micros / 1000000).toFixed(2) : "0.00",
            conversions: c.metrics?.conversions || 0,
            conversions_value: c.metrics?.conversions_value || 0,
            ctr: c.metrics?.ctr ? (c.metrics.ctr * 100).toFixed(2) + '%' : "0%",
            average_cpc: c.metrics?.average_cpc ? (c.metrics.average_cpc / 1000000).toFixed(2) : "0.00"
        }));
    } catch (error: any) {
        throw new Error(`Failed to list campaigns: ${error.message}`);
    }
}

export async function pauseCampaign(campaignId: string, customerId?: string) {
    try {
        const customer = getCustomer(customerId);
        // For google-ads-api update, it takes an array of operations usually
        await customer.campaigns.update([
            {
                id: campaignId as any,
                status: 'PAUSED' as any, // Enum type
            }
        ]);
        
        return { success: true, message: `Campaign ${campaignId} paused successfully.` };
    } catch (error: any) {
        throw new Error(`Failed to pause campaign: ${error.message}`);
    }
}
