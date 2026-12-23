import "./pos.css";
import { PosWorkspace } from "@/components/PosWorkspace";
import { selectRows } from "@/lib/supabase";
export const dynamic = "force-dynamic";
type Customer = { id: string; full_name: string; phone: string | null; email: string | null };
export default async function Page() {
  const customers = await selectRows<Customer>("luviaos_customers", { select: "id,full_name,phone,email", order: "full_name.asc", limit: "500" });
  return <main className="page pos-page"><PosWorkspace customers={customers}/></main>;
}
