"use client";

import { useState } from "react";
import { ScanText, UploadCloud } from "lucide-react";

type TesseractWorker = {
  recognize: (image: File) => Promise<{ data: { text: string } }>;
  setParameters: (parameters: Record<string, string>) => Promise<void>;
  terminate: () => Promise<void>;
};
type TesseractApi = {
  createWorker: (language: string, oem?: number, options?: { logger?: (event: { status?: string; progress?: number }) => void }) => Promise<TesseractWorker>;
};
declare global {
  interface Window { Tesseract?: TesseractApi }
}

const TESSERACT_SCRIPT = "https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.min.js";

async function loadTesseract(): Promise<TesseractApi> {
  if (window.Tesseract) return window.Tesseract;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-tesseract-loader="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Impossible de charger le moteur OCR.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = TESSERACT_SCRIPT;
    script.async = true;
    script.dataset.tesseractLoader = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Impossible de charger le moteur OCR. Vérifiez votre connexion."));
    document.head.appendChild(script);
  });
  if (!window.Tesseract) throw new Error("Le moteur OCR n'a pas pu démarrer.");
  return window.Tesseract;
}

export function PassportPhotoOCR({ onText }: { onText: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function scan(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choisissez une photo JPG, PNG ou WEBP.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage("La photo doit faire 8 Mo maximum.");
      return;
    }

    setBusy(true);
    setMessage("Chargement du moteur OCR…");
    let worker: TesseractWorker | undefined;
    try {
      const tesseract = await loadTesseract();
      worker = await tesseract.createWorker("eng", 1, {
        logger: event => {
          if (event.status === "recognizing text") {
            setMessage(`Lecture du passeport… ${Math.round((event.progress ?? 0) * 100)}%`);
          }
        },
      });
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<",
        tessedit_pageseg_mode: "6",
      });
      setMessage("Lecture de la zone MRZ dans votre navigateur…");
      const result = await worker.recognize(file);
      const text = result.data.text ?? "";
      if (!text.trim()) throw new Error("Aucun texte détecté. Essayez une photo nette, sans reflet, montrant la page identité entière.");
      onText(text);
      setMessage("Lecture terminée. Vérifiez les informations extraites avec le passeport original.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Échec de la lecture du passeport.");
    } finally {
      if (worker) await worker.terminate().catch(() => undefined);
      setBusy(false);
    }
  }

  return (
    <div className="pos-mrz">
      <div>
        <UploadCloud size={18} />
        <div>
          <b>Importer une photo de passeport</b>
          <p>Lecture de la zone MRZ directement dans votre navigateur. La photo n&apos;est pas envoyée à LuviaOS.</p>
        </div>
      </div>
      <label className="pos-add-passenger" style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 10 }}>
        <ScanText size={15} />{busy ? "Analyse…" : "Choisir une photo"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={event => { void scan(event.target.files?.[0]); event.currentTarget.value = ""; }}
          style={{ display: "none" }}
        />
      </label>
      <small>{message || "Traitement dans le navigateur. Le moteur OCR et son modèle sont chargés depuis un CDN public ; aucune image de passeport n'est transmise au serveur ou au CDN."}</small>
    </div>
  );
}
