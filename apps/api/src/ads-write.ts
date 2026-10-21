import { googleCustomer } from './ads-read';
import type { AdAccount } from './chat';
import { setTimeout as delay } from 'node:timers/promises';

export function classifyActionFailure(error: unknown): { status: 'failed' | 'uncertain'; code: string } {
  const value = error as { errors?: Array<{ error_code?: Record<string, unknown> }>; message?: string; status?: number; httpStatus?: number } | null;
  const googleCode = value?.errors?.[0]?.error_code && Object.entries(value.errors[0].error_code)[0];
  if (googleCode) return { status: 'failed', code: `google_ads.${String(googleCode[1]).slice(0, 64)}` };
  if (value?.message === 'Campanha não pertence à conta selecionada') return { status: 'failed', code: 'campaign_not_in_account' };
  if (value?.message === 'ID de campanha inválido') return { status: 'failed', code: 'invalid_campaign_id' };
  if (value?.message?.includes('não configurado no servidor')) return { status: 'failed', code: 'platform_not_configured' };
  const httpStatus = value?.status || value?.httpStatus;
  if (httpStatus === 400 || httpStatus === 403 || httpStatus === 404) return { status: 'failed', code: `platform_http_${httpStatus}` };
  return { status: 'uncertain', code: value?.message === 'pause_not_verified' ? 'pause_not_verified' : 'transport_or_unknown' };
}

export async function pauseCampaign(account: AdAccount, campaignId: string): Promise<unknown> {
  if (!/^[0-9]{1,25}$/.test(campaignId)) throw new Error('ID de campanha inválido');
  if (account.platform === 'google_ads') {
    const customer = googleCustomer(account.account_id);
    const { enums } = require('google-ads-api') as typeof import('google-ads-api');
    const isPaused = (status: unknown) => status === 'PAUSED' || status === enums.CampaignStatus.PAUSED;
    const query = `SELECT campaign.id, campaign.resource_name, campaign.status FROM campaign WHERE campaign.id = ${campaignId} LIMIT 1`;
    const found = await customer.query(query);
    const campaign = found.find((row: any) => String(row.campaign?.id) === campaignId)?.campaign;
    if (!campaign?.resource_name) throw new Error('Campanha não pertence à conta selecionada');
    if (!isPaused(campaign.status)) {
      await customer.campaigns.update([{ resource_name: campaign.resource_name, status: enums.CampaignStatus.PAUSED }]);
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const verification = await customer.query(query);
      if (verification.some((row: any) => String(row.campaign?.id) === campaignId && isPaused(row.campaign?.status)))
        return { platform: 'google_ads', campaign_id: campaignId, status: 'PAUSED', verified: true };
      if (attempt < 2) await delay(700);
    }
    throw new Error('pause_not_verified');
  }
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) throw new Error('Meta Ads não configurado no servidor');
  const sdk = require('facebook-nodejs-business-sdk') as any;
  sdk.FacebookAdsApi.init(token);
  const campaign = await new sdk.Campaign(campaignId).read([sdk.Campaign.Fields.account_id, sdk.Campaign.Fields.name, sdk.Campaign.Fields.status]);
  if (String(campaign.account_id) !== account.account_id.replace(/^act_/, '')) throw new Error('Campanha não pertence à conta selecionada');
  if (campaign.status !== 'PAUSED') await new sdk.Campaign(campaignId, { status: sdk.Campaign.Status.paused }).update([]);
  for (let attempt = 0; attempt < 3; attempt++) {
    const verification = await new sdk.Campaign(campaignId).read([sdk.Campaign.Fields.status]);
    if (verification.status === 'PAUSED') return { platform: 'meta_ads', campaign_id: campaignId, status: 'PAUSED', verified: true };
    if (attempt < 2) await delay(700);
  }
  throw new Error('pause_not_verified');
}
