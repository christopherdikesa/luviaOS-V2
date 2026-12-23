import { PriceCalendar } from "@/components/PriceCalendar";
import { CalendarRange } from "lucide-react";

export default function Page() {
  return (
    <main className="page price-calendar-page">
      <header className="pc-page-heading">
        <div>
          <span className="pc-eyebrow"><CalendarRange size={14}/> INTELLIGENCE TARIFAIRE</span>
          <h1>Calendrier des prix</h1>
          <p>Repérez les périodes économiques et comparez plusieurs destinations avant de conseiller un client.</p>
        </div>
      </header>
      <PriceCalendar/>
    </main>
  );
}
