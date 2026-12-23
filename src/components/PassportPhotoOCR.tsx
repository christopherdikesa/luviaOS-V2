"use client";
import { useState } from "react";
import { ScanText, UploadCloud } from "lucide-react";
export function PassportPhotoOCR({onText}:{onText:(text:string)=>void}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function scan(file?:File) {
    if(!file)return;
    if(!file.type.startsWith("image/")){setMessage("Choisissez une photo JPG, PNG ou WEBP.");return;}
    if(file.size>8*1024*1024){setMessage("La photo doit faire 8 Mo maximum.");return;}
    setBusy(true);setMessage("Lecture OCR en cours…");
    try{
      const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Lecture du fichier impossible."));reader.readAsDataURL(file);});
      const response=await fetch("/api/booking/passport-ocr",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({imageBase64:dataUrl})});
      const data=await response.json() as {text?:string;error?:string};
      if(!response.ok)throw new Error(data.error??"OCR indisponible.");
      if(!data.text?.trim())throw new Error("Aucun texte détecté. Essayez une photo nette, cadrée sur la page identité.");
      onText(data.text);setMessage("Texte reconnu. Vérifiez la MRZ et chaque donnée avec le passeport original.");
    }catch(error){setMessage(error instanceof Error?error.message:"Échec OCR.");}
    finally{setBusy(false);}
  }
  return <div className="pos-mrz">
    <div><UploadCloud size={18}/><div><b>Importer une photo de passeport</b><p>OCR de la page identité, puis vérification manuelle obligatoire.</p></div></div>
    <label className="pos-add-passenger" style={{display:"inline-flex",alignItems:"center",gap:8,marginTop:10}}>
      <ScanText size={15}/>{busy?"Analyse…":"Choisir une photo"}
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{void scan(e.target.files?.[0]);e.currentTarget.value="";}} style={{display:"none"}}/>
    </label>
    <small>{message||"La photo est transmise à Google Cloud Vision pour l’OCR. Elle n’est pas enregistrée par LuviaOS."}</small>
  </div>;
}
