import { listCampaigns } from './src/tools/campaignTools';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
    console.log("Conectando ao Google Ads...");
    try {
        const campaigns = await listCampaigns();
        console.log("Sucesso! Aqui estão as suas campanhas:");
        console.table(campaigns);
    } catch (error) {
        console.error("Erro ao listar campanhas:", error);
    }
}

run();
