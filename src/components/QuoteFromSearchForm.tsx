"use client";

import { quoteFromSearch } from "@/lib/actions";

type Customer = { id: string; full_name: string };
type QuoteRow = { id: string; title: string; detail: string; price: number; currency: string };

export function QuoteFromSearchForm({ r, customers }: { r: QuoteRow; customers: Customer[] }) {
  return <form action={quoteFromSearch} className="search-quote-form">
    <input type="hidden" name="title" value={r.title + " · " + r.detail}/>
    <input type="hidden" name="currency" value={r.currency}/>
    <input type="hidden" name="cost" value={r.price.toFixed(2)}/>
    <select name="customerId" required aria-label="Client">
      <option value="">Client…</option>
      {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.full_name}</option>)}
    </select>
    <input name="total" defaultValue={r.price.toFixed(2)} inputMode="decimal" aria-label="Prix de vente" size={9}/>
    <button className="btn">Créer le devis</button>
  </form>;
}
