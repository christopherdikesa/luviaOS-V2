function safe(value:string){return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E]/g," ").replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)").slice(0,100);}
export function buildVoucherPdf(lines:string[]){
 const commands=lines.slice(0,24).map((line,index)=>"BT /F1 "+(index===0?"18":"11")+" Tf 48 "+(790-index*28)+" Td ("+safe(line)+") Tj ET").join("\n");
 const stream=commands+"\n";
 const objects=[
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Length "+Buffer.byteLength(stream,"binary")+" >>\nstream\n"+stream+"endstream",
 ];
 let pdf="%PDF-1.4\n";
 const offsets=[0];
 objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf,"binary"));pdf+=(index+1)+" 0 obj\n"+object+"\nendobj\n";});
 const xref=Buffer.byteLength(pdf,"binary");
 pdf+="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
 for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,"0")+" 00000 n \n";
 pdf+="trailer << /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF";
 return Buffer.from(pdf,"binary");
}
