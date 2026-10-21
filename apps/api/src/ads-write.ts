import { googleCustomer } from './ads-read';
import type { AdAccount } from './chat';

export async function pauseCampaign(account: AdAccount, campaignId: string): Promise<unknown> {
  if (!/^[0-9]{1,25}$/.test(campaignId)) throw new Error('ID de campanha inválido');
  if (account.platform === 'google_ads') {
    const customer = googleCustomer(account.account_id);
    const found = await customer.query(`SELECT campaign.id, campaign.name, campaign.status FROM campaign WHERE campaign.id = ${campaignId} LIMIT 1`);
    if (!found.some((row: any) => String(row.campaign?.id) === campaignId)) throw new Error('Campanha não pertence à conta selecionada');
    await customer.campaigns.update([{ id: campaignId as any, status: 'PAUSED' as any }]);
    return { platform: 'google_ads', campaign_id: campaignId, status: 'PAUSED' };
  }
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error('Meta Ads não configurado no servidor');
  const sdk = require('facebook-nodejs-business-sdk') as any;
  sdk.FacebookAdsApi.init(token);
  const campaign = await new sdk.Campaign(campaignId).read([sdk.Campaign.Fields.account_id, sdk.Campaign.Fields.name, sdk.Campaign.Fields.status]);
  if (String(campaign.account_id) !== account.account_id.replace(/^act_/, '')) throw new Error('Campanha não pertence à conta selecionada');
  await new sdk.Campaign(campaignId, { status: sdk.Campaign.Status.paused }).update([]);
  return { platform: 'meta_ads', campaign_id: campaignId, status: 'PAUSED' };
}
