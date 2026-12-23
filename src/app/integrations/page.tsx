import { IntegrationsWorkspace } from "@/components/IntegrationsWorkspace";
import { Plug } from "lucide-react";

export default function Page() {
  return (
    <main className="page integrations-page">
      <header className="pc-page-heading">
        <div>
          <span className="pc-eyebrow"><Plug size={14}/> CONNECTED WORKSPACE</span>
          <h1>Intégrations</h1>
          <p>Reliez les outils de communication, de gestion et de suivi utilisés par votre agence.</p>
        </div>
      </header>
      <IntegrationsWorkspace/>
    </main>
  );
}
