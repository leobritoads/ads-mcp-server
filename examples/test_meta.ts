import { listMetaCampaigns } from './src/tools/metaTools';
import dotenv from 'dotenv';

dotenv.config();

async function run() {
    console.log("Buscando campanhas e resultados dos últimos 7 dias no Meta Ads...");
    try {
        // Chamando a ferramenta que criamos com o preset de data
        const results = await listMetaCampaigns({
            date_preset: 'last_7d'
        });
        
        if (results.length === 0) {
            console.log("Nenhuma campanha encontrou resultados (com gastos ou impressões) nos últimos 7 dias.");
            return;
        }

        // Formatando os dados para a tabela
        const tableData = results.map((r: any) => ({
            "Campanha": r.campaign_name,
            "Custo (R$)": r.spend || "0.00",
            "Impressões": r.impressions || 0,
            "Cliques": r.clicks || 0,
            "CTR (%)": r.ctr || "0",
            "CPC (R$)": r.cpc || "0.00",
            "Compras": r.purchases || 0,
            "Valor (R$)": r.purchase_value || "0.00"
        }));

        console.table(tableData);
    } catch (error) {
        console.error("Erro ao puxar dados do Meta Ads:", error);
    }
}

run();
