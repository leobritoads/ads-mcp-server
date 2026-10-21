export function googleCustomer(accountId: string) {
  const { GOOGLE_ADS_CLIENT_ID, GOOGLE_ADS_CLIENT_SECRET, GOOGLE_ADS_DEVELOPER_TOKEN, GOOGLE_ADS_REFRESH_TOKEN, GOOGLE_ADS_MCC_ID } = process.env;
  if (!GOOGLE_ADS_CLIENT_ID || !GOOGLE_ADS_CLIENT_SECRET || !GOOGLE_ADS_DEVELOPER_TOKEN || !GOOGLE_ADS_REFRESH_TOKEN) throw new Error('Google Ads não configurado no servidor');
  const { GoogleAdsApi } = require('google-ads-api') as typeof import('google-ads-api');
  const api = new GoogleAdsApi({ client_id: GOOGLE_ADS_CLIENT_ID, client_secret: GOOGLE_ADS_CLIENT_SECRET, developer_token: GOOGLE_ADS_DEVELOPER_TOKEN });
  return api.Customer({ customer_id: accountId, login_customer_id: GOOGLE_ADS_MCC_ID || undefined, refresh_token: GOOGLE_ADS_REFRESH_TOKEN });
}

export async function listGoogleCampaigns(accountId: string) {
  const customer = googleCustomer(accountId);
  return customer.report({
    entity: 'campaign',
    attributes: ['campaign.id', 'campaign.name', 'campaign.status', 'metrics.impressions', 'metrics.clicks', 'metrics.cost_micros', 'metrics.conversions', 'metrics.conversions_value', 'metrics.ctr', 'metrics.average_cpc'] as any,
    limit: 50
  });
}

export async function queryGoogle(accountId: string, query: string) {
  return googleCustomer(accountId).query(query);
}

export async function googleCampaignPerformance(accountId: string, period: string) {
  const [rows, customer] = await Promise.all([
    queryGoogle(accountId, `SELECT campaign.id, campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM campaign WHERE segments.date DURING ${period} LIMIT 100`),
    queryGoogle(accountId, 'SELECT customer.currency_code FROM customer LIMIT 1')
  ]);
  return {
    currency_code: customer[0]?.customer?.currency_code || null,
    rows: rows.map((row: any) => ({
      campaign_id: String(row.campaign?.id || ''), campaign_name: row.campaign?.name || '', campaign_status: row.campaign?.status || '',
      impressions: Number(row.metrics?.impressions || 0), clicks: Number(row.metrics?.clicks || 0),
      spend: Number(row.metrics?.cost_micros || 0) / 1_000_000,
      conversions: Number(row.metrics?.conversions || 0), conversion_value: Number(row.metrics?.conversions_value || 0)
    }))
  };
}

export async function listMetaCampaigns(accountId: string, datePreset: string) {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error('Meta Ads não configurado no servidor');
  const sdk = require('facebook-nodejs-business-sdk') as any;
  sdk.FacebookAdsApi.init(token);
  const account = new sdk.AdAccount(accountId);
  const fields = ['campaign_id', 'campaign_name', 'spend', 'impressions', 'clicks', 'cpc', 'cpm', 'ctr', 'actions', 'action_values', 'cost_per_action_type'];
  const insights = await account.getInsights(fields, { level: 'campaign', limit: 100, date_preset: datePreset });
  const details = await account.read([sdk.AdAccount.Fields.currency]);
  return { currency_code: details.currency || null, rows: Array.from(insights).map((row: any) => ({
    campaign_id: row.campaign_id, campaign_name: row.campaign_name, spend: Number(row.spend || 0),
    impressions: Number(row.impressions || 0), clicks: Number(row.clicks || 0),
    cpc: row.cpc == null ? null : Number(row.cpc), cpm: row.cpm == null ? null : Number(row.cpm),
    ctr: row.ctr == null ? null : Number(row.ctr), actions: row.actions || [], action_values: row.action_values || [],
    cost_per_action_type: row.cost_per_action_type || []
  })) };
}
