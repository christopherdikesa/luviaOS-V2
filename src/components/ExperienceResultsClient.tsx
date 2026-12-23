import { money } from "@/lib/format";
import type { Result } from "@/components/Results";
export function ExperienceResultsClient({rows}:{rows:Result[]}){
 return <ul className="list experience-results">{rows.map(row=><li key={row.id}>
  <div><b>{row.title}</b><span>{row.detail}</span><em>{money(Math.round(row.price*100),row.currency)}</em>
   <small>Fiche détaillée et réservation à connecter au flux Experiences Nuitee.</small>
  </div>
 </li>)}</ul>;
}
