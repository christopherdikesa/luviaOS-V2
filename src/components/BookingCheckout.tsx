"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CreditCard, FileDown, Mail, MessageCircle } from "lucide-react";
import { PassportPhotoOCR } from "@/components/PassportPhotoOCR";
declare global { interface Window { Stripe?: (key:string)=>StripeInstance } }
type StripeInstance={elements:()=>{create:(type:"card")=>StripeCard};confirmCardPayment:(secret:string,data:{payment_method:{card:StripeCard}})=>Promise<{paymentIntent?:{status:string};error?:{message?:string}}>};
type StripeCard={mount:(selector:string)=>void;destroy:()=>void};
type Product="FLIGHT"|"HOTEL";
type Props={product:Product;offerId:string;title:string;detail:string;price:string;currency:string};
const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z '-]/g,"").toUpperCase();
function parseMrz(text:string){
 const lines=text.toUpperCase().split(/\r?\n/).map(s=>s.replace(/\s/g,"")).filter(s=>s.length>=30);
 const first=lines.find(s=>s.startsWith("P<")),second=lines.find(s=>/^[A-Z0-9<]{28,}$/.test(s)&&s!==first);
 if(!first||!second||second.length<27)return null;
 const names=first.slice(5).split("<<");
 const date=(raw:string,pivot:number)=>{if(!/^\d{6}$/.test(raw))return "";const yy=Number(raw.slice(0,2));return (yy>pivot?1900+yy:2000+yy)+"-"+raw.slice(2,4)+"-"+raw.slice(4,6);};
 return {lastName:clean((names[0]??"").replace(/</g," ")),firstName:clean((names[1]??"").replace(/</g," ")),passportNumber:second.slice(0,9).replace(/</g,""),dateOfBirth:date(second.slice(13,19),30),passportExpiry:date(second.slice(21,27),50)};
}
export function BookingCheckout({product,offerId,title,detail,price,currency}:Props){
 const [firstName,setFirstName]=useState(""),[lastName,setLastName]=useState(""),[email,setEmail]=useState(""),[phoneCode,setPhoneCode]=useState("+243"),[phone,setPhone]=useState("");
 const [dob,setDob]=useState(""),[gender,setGender]=useState(""),[nationality,setNationality]=useState("CD"),[passport,setPassport]=useState(""),[expiry,setExpiry]=useState(""),[issueCountry,setIssueCountry]=useState("CD");
 const [sessionId,setSessionId]=useState(""),[transactionId,setTransactionId]=useState(""),[clientSecret,setClientSecret]=useState(""),[bookingId,setBookingId]=useState(""),[bookingStatus,setBookingStatus]=useState(""),[stripeKey,setStripeKey]=useState(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY??"");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[emailTo,setEmailTo]=useState("");
 const stripeRef=useRef<StripeInstance|null>(null),cardRef=useRef<StripeCard|null>(null);
 useEffect(()=>{
  if(!stripeKey||!sessionId||!clientSecret)return;
  const mount=()=>{if(!window.Stripe||stripeRef.current)return;stripeRef.current=window.Stripe(stripeKey);cardRef.current=stripeRef.current.elements().create("card");cardRef.current.mount("#booking-stripe-card");};
  if(window.Stripe){mount();return;}
  const script=document.createElement("script");script.src="https://js.stripe.com/v3/";script.async=true;script.onload=mount;document.head.appendChild(script);
  return()=>{cardRef.current?.destroy();cardRef.current=null;};
 },[stripeKey,sessionId,clientSecret]);
