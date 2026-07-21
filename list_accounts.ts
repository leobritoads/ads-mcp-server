import { queryGoogleAds } from './src/tools/advancedTools';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
    console.log("Consultando a MCC para listar todas as contas vinculadas...");
    try {
        const mccId = process.env.GOOGLE_ADS_MCC_ID;
        if (!mccId) {
            console.error("Erro: GOOGLE_ADS_MCC_ID não está definido no .env");
            return;
        }

        // A consulta na tabela customer_client lista todas as subcontas
        const query = `
            SELECT 
                customer_client.id, 
                customer_client.descriptive_name, 
                customer_client.manager 
            FROM customer_client 
            WHERE customer_client.level <= 1
        `;
        
        // Passamos o mccId para fazer a consulta no nível da MCC
        const results = await queryGoogleAds(query, mccId);
        
        const formattedAccounts = results.map((row: any) => ({
            'Account ID': row.customer_client.id,
            'Name': row.customer_client.descriptive_name || '(Sem nome)',
            'Is Manager (MCC)': row.customer_client.manager ? 'Sim' : 'Não'
        }));

        console.table(formattedAccounts);
    } catch (error) {
        console.error("Erro ao listar contas da MCC:", error);
    }
}

run();
