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

export async function listMetaCampaigns(accountId: string, datePreset: string) {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error('Meta Ads não configurado no servidor');
  const sdk = require('facebook-nodejs-business-sdk') as any;
  sdk.FacebookAdsApi.init(token);
  const account = new sdk.AdAccount(accountId);
  const fields = ['campaign_id', 'campaign_name', 'spend', 'impressions', 'clicks', 'cpc', 'cpm', 'ctr', 'actions', 'action_values', 'cost_per_action_type'];
  const insights = await account.getInsights(fields, { level: 'campaign', limit: 100, date_preset: datePreset });
  return Array.from(insights);
}
