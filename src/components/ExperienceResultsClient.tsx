import Link from "next/link";
import { money } from "@/lib/format";
import type { Result } from "@/components/Results";
export function ExperienceResultsClient({rows}:{rows:Result[]}){
 return <ul className="list experience-results">{rows.map(row=><li key={row.id}>
  <div><b>{row.title}</b><span>{row.detail}</span><em>{money(Math.round(row.price*100),row.currency)}</em>
   <Link className="btn" href={"/experiences/"+encodeURIComponent(row.id)+"?currency="+encodeURIComponent(row.currency)}>Voir les détails</Link>
  </div>
 </li>)}</ul>;
}
