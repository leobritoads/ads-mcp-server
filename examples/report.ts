import { queryGoogleAds } from './src/tools/advancedTools';
import { getAdAccount } from './src/metaAdsClient';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
    console.log("=== RELATÓRIO: MONARCAS PIZZAS (JUNHO/2026) ===");
    console.log("Processando dados do Google Ads e Meta Ads...\n");

    const startDate = '2026-06-01';
    const endDate = '2026-06-30';

    try {
        // --- GOOGLE ADS (Temporarily disabled due to invalid_grant) ---
        // const googleAdsAccountId = '4681252823'; // Monarca'S
        // const gaql = `
        //     SELECT 
        //         metrics.cost_micros, 
        //         metrics.impressions, 
        //         metrics.clicks, 
        //         metrics.conversions, 
        //         metrics.conversions_value 
        //     FROM customer 
        //     WHERE segments.date >= '${startDate}' AND segments.date <= '${endDate}'
        // `;
        // 
        // const googleRes = await queryGoogleAds(gaql, googleAdsAccountId);
        // 
        // let gCost = 0, gImps = 0, gClicks = 0, gConv = 0, gConvVal = 0;
        // 
        // if (googleRes && googleRes.length > 0) {
        //     const metrics = googleRes[0].metrics || {};
        //     gCost = (metrics.cost_micros || 0) / 1000000;
        //     gImps = metrics.impressions || 0;
        //     gClicks = metrics.clicks || 0;
        //     gConv = metrics.conversions || 0;
        //     gConvVal = metrics.conversions_value || 0;
        // }
        // 
        // const gCpm = gImps > 0 ? (gCost / gImps) * 1000 : 0;
        // const gCtr = gImps > 0 ? (gClicks / gImps) * 100 : 0;
        // const gCpc = gClicks > 0 ? (gCost / gClicks) : 0;
        // const gTicket = gConv > 0 ? (gConvVal / gConv) : 0;
        // const gCpa = gConv > 0 ? (gCost / gConv) : 0;
        // const gTxConv = gClicks > 0 ? (gConv / gClicks) * 100 : 0;
        // const gRoas = gCost > 0 ? (gConvVal / gCost) : 0;
        // 
        // console.log("--- GOOGLE ADS ---");
        // console.table({
        //     "Valor Investido": `R$ ${gCost.toFixed(2)}`,
        //     "Impressões": gImps,
        //     "CPM": `R$ ${gCpm.toFixed(2)}`,
        //     "Cliques": gClicks,
        //     "CTR": `${gCtr.toFixed(2)}%`,
        //     "CPC": `R$ ${gCpc.toFixed(2)}`,
        //     "Vendas (Conv)": gConv.toFixed(2),
        //     "Valor das Vendas": `R$ ${gConvVal.toFixed(2)}`,
        //     "Ticket Médio": `R$ ${gTicket.toFixed(2)}`,
        //     "Custo p/ Venda": `R$ ${gCpa.toFixed(2)}`,
        //     "Tx. Conv.": `${gTxConv.toFixed(2)}%`,
        //     "ROAS": `${gRoas.toFixed(2)}x`
        // });

        // --- META ADS ---
        const metaAccountId = 'act_1274054086661955';
        const account = getAdAccount(metaAccountId);
        
        const insights = await account.getInsights([
            'spend', 'impressions', 'cpm', 'clicks', 'inline_link_clicks', 'ctr', 'cpc', 'actions', 'action_values'
        ], {
            level: 'account',
            time_range: { since: startDate, until: endDate }
        });

        let mCost = 0, mImps = 0, mCpm = 0, mClicks = 0, mLinkClicks = 0, mCtr = 0, mCpc = 0;
        let mVisitasPerfil = 0, mVisitasCardapio = 0, mCompras = 0, mValorCompras = 0;

        if (insights && insights.length > 0) {
            const data = insights[0];
            mCost = parseFloat(data.spend) || 0;
            mImps = parseInt(data.impressions) || 0;
            mCpm = parseFloat(data.cpm) || 0;
            mClicks = parseInt(data.clicks) || 0;
            mLinkClicks = parseInt(data.inline_link_clicks) || mClicks; // Fallback to all clicks if inline not avail
            mCtr = parseFloat(data.ctr) || 0;
            mCpc = parseFloat(data.cpc) || 0;

            if (data.actions) {
                // Trying to extract common action types for the requested metrics
                const getAction = (name: string) => parseInt(data.actions.find((a:any) => a.action_type === name)?.value || '0');
                
                mCompras = getAction('purchase');
                mVisitasPerfil = getAction('instagram_profile_engagement') + getAction('onsite_conversion.post_save'); // Heuristic, may need exact string
                mVisitasCardapio = getAction('landing_page_view') || getAction('outbound_clicks') || getAction('link_click');
            }

            if (data.action_values) {
                const getVal = (name: string) => parseFloat(data.action_values.find((a:any) => a.action_type === name)?.value || '0');
                mValorCompras = getVal('purchase');
            }
        }

        const mCpVisita = mVisitasPerfil > 0 ? (mCost / mVisitasPerfil) : 0;
        const mCustoCardapio = mVisitasCardapio > 0 ? (mCost / mVisitasCardapio) : 0;
        const mTxCliquesCardapio = mLinkClicks > 0 ? (mVisitasCardapio / mLinkClicks) * 100 : 0;
        const mTicket = mCompras > 0 ? (mValorCompras / mCompras) : 0;
        const mCpa = mCompras > 0 ? (mCost / mCompras) : 0;
        const mTxConv = mVisitasCardapio > 0 ? (mCompras / mVisitasCardapio) * 100 : 0;
        const mRoas = mCost > 0 ? (mValorCompras / mCost) : 0;

        console.log("\n--- META ADS ---");
        console.table({
            "Valor Investido": `R$ ${mCost.toFixed(2)}`,
            "Impressões": mImps,
            "CPM": `R$ ${mCpm.toFixed(2)}`,
            "Cliques no Link": mLinkClicks,
            "CTR": `${mCtr.toFixed(2)}%`,
            "CPC": `R$ ${mCpc.toFixed(2)}`,
            "Visitas ao Perfil (Aprox)": mVisitasPerfil,
            "CP Visita": `R$ ${mCpVisita.toFixed(2)}`,
            "Visitas ao Cardápio (LPV)": mVisitasCardapio,
            "Custo por Cardápio": `R$ ${mCustoCardapio.toFixed(2)}`,
            "Tx Cliques > Cardápio": `${mTxCliquesCardapio.toFixed(2)}%`,
            "Vendas (Conv)": mCompras,
            "Valor das Vendas": `R$ ${mValorCompras.toFixed(2)}`,
            "Custo p/ Venda": `R$ ${mCpa.toFixed(2)}`,
            "Ticket Médio": `R$ ${mTicket.toFixed(2)}`,
            "Tx. Conv.": `${mTxConv.toFixed(2)}%`,
            "ROAS": `${mRoas.toFixed(2)}x`
        });

    } catch (e) {
        console.error("ERRO FATAL:", e);
    }
}
run();
