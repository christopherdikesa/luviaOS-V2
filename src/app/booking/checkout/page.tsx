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
 const passengerCount=Math.max(1,Math.min(9,Number(one(q.passengerCount)||1)));
 const passengerTypes=one(q.passengerTypes).split(",").map(Number).filter(value=>[0,1,2].includes(value)).slice(0,passengerCount);
 while(passengerTypes.length<passengerCount)passengerTypes.push(0);
 let roomOccupancies=[1];
 try{const parsed=JSON.parse(one(q.roomOccupancies));if(Array.isArray(parsed)&&parsed.length>0)roomOccupancies=parsed.map(value=>Math.max(1,Math.min(8,Number(value)||1))).slice(0,8);}catch{}
 return <BookingCheckout product={type as "FLIGHT"|"HOTEL"} passengerCount={passengerCount} passengerTypes={passengerTypes} roomOccupancies={roomOccupancies} offerId={offerId} title={one(q.title).slice(0,240)} detail={one(q.detail).slice(0,500)} price={price} currency={currency}/>;
}
