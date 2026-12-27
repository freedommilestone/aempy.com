import original from "../data.json";
import catalog from "../catalog.json";
const games=[...original,...catalog.games.filter(g=>g.history.length>1)];

export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function GET() {
  const results = [];
  for (let i = 0; i < games.length; i += 9) {
    results.push(...await Promise.all(games.slice(i, i+9).map(async game => {
      try {
        const response = await fetch(`https://steamcharts.com/app/${game.id}/chart-data.json`, {
          next: {revalidate: 3600}, signal: AbortSignal.timeout(2800)
        });
        if (response.ok) {
          const points: number[][] = await response.json();
          const history = points.slice(-195).filter(([t,n]) => Number.isFinite(t) && Number.isFinite(n) && n >= 0);
          if (history.length >= 24 && history.at(-1)![0] > game.history.at(-1)![0]) return {...game,history};
        }
      } catch { /* Keep the dated snapshot when the upstream feed is unavailable. */ }
      return game;
    })));
  }
  return Response.json(results.map(({id,history})=>({id,history})),{headers:{"Cache-Control":"public, s-maxage=3600, stale-while-revalidate=86400"}});
}
