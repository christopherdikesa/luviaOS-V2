import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function Page() {
  return (
    <main className="module-page">
      <Link href="/" className="back"><ArrowLeft size={16}/> Workspace</Link>
      <div className="module-title">
        <span className="module-icon"><span aria-hidden="true">✦</span></span>
        <div><span className="eyebrow">WORKSPACE CONFIGURATION</span><h1>Settings</h1><p>Configure workspace preferences and provider integrations.</p></div>
      </div>
      <div className="notice"><strong>Module scaffolded</strong><p>This area is part of the initial single-user workspace. Its data workflows and screens will be implemented in the next development steps.</p></div>
    </main>
  );
}
