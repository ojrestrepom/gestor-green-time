"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function ExportInventory({report,filters}:{report:"stock"|"history"|"series"|"valuation";filters:object}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/inventory/export",{
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({report,filters}),
      });
      if (!response.ok) {
        if (response.status===400) setError("Acota los filtros. La exportación admite hasta 10.000 registros.");
        else setError("No se pudo exportar. Revisa tus permisos e inténtalo de nuevo.");
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href=url;
      link.download=({stock:"existencias",history:"kardex",series:"series",valuation:"valoracion"}[report])+".csv";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch {
      setError("No se pudo exportar. Revisa el acceso o reduce los filtros e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }
  return <div><Button icon={Download} variant="secondary" loading={busy} onClick={download}>{report==="valuation"?"Exportar valoración CSV":"Exportar CSV"}</Button>
    {error && <p role="alert">{error}</p>}</div>;
}
