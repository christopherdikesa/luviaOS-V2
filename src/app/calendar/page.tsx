import { IntegrationRecordsWorkspace } from "@/components/IntegrationRecordsWorkspace";
export default function Page(){ return <main className="page"><header><h1>Agenda</h1><p>Événements synchronisés depuis Google Calendar et Outlook.</p></header><IntegrationRecordsWorkspace type="event"/></main>; }
