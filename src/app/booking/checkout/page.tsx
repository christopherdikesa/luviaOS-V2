import { notFound } from "next/navigation";
import { BookingCheckout } from "@/components/BookingCheckout";
export const dynamic="force-dynamic";
type Q=Record<string,string|string[]|undefined>;
const one=(v:string|string[]|undefined)=>Array.isArray(v)?v[0]??"":v??"";
export default async function Page({searchParams}:{searchParams:Promise<Q>}){
 const q=await searchParams,type=one(q.type).toUpperCase(),offerId=one(q.offerId).trim();
 if(!["FLIGHT","HOTEL"].includes(type)||!offerId)notFound();
 const price=one(q.price),currency=one(q.currency).toUpperCase();
 if(!/^\d+(?:\.\d+)?$/.test(price)||!["USD","EUR","CDF"].includes(currency))notFound();
 return <BookingCheckout product={type as "FLIGHT"|"HOTEL"} offerId={offerId} title={one(q.title).slice(0,240)} detail={one(q.detail).slice(0,500)} price={price} currency={currency}/>;
}
