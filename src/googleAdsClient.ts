import { GoogleAdsApi } from 'google-ads-api';
import dotenv from 'dotenv';

dotenv.config();

// Inicializa a API do Google Ads com as credenciais OAuth e Developer Token
export const client = new GoogleAdsApi({
  client_id: process.env.GOOGLE_ADS_CLIENT_ID || '',
  client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET || '',
  developer_token: process.env.GOOGLE_ADS_DEVELOPER_TOKEN || '',
});

/**
 * Retorna o objeto Customer autenticado para realizar as chamadas à API
 * @param targetCustomerId (Opcional) ID da conta cliente que queremos acessar. Se não for passado, usa a conta padrão do .env.
 */
export const getCustomer = (targetCustomerId?: string) => {
    const customerId = targetCustomerId || process.env.GOOGLE_ADS_CUSTOMER_ID;
    const refreshToken = process.env.GOOGLE_ADS_REFRESH_TOKEN;
    const mccId = process.env.GOOGLE_ADS_MCC_ID;
    
    if (!customerId || !refreshToken) {
        throw new Error("Credenciais do Google Ads faltando no arquivo .env (CUSTOMER_ID ou REFRESH_TOKEN)");
    }

    return client.Customer({
        customer_id: customerId,
        login_customer_id: mccId || undefined, // Isso permite operar as contas filhas usando a permissão da MCC
        refresh_token: refreshToken,
    });
};
