import Link from "next/link";
import { PERMISSIONS } from "@/constants/permissions";

const links = [
  ["/inventory","Existencias"], ["/inventory/initial","Inventario inicial"],
  ["/inventory/adjustments","Ajustes"], ["/inventory/transfers","Transferencias"],
  ["/inventory/history","Kardex"], ["/inventory/series","Números de serie"],
  ["/inventory/valuation","Valoración"],
] as const;
export function InventoryNav({current,permissions}:{current:string;permissions:readonly string[]}) {
  return <nav aria-label="Inventarios" className="flex flex-wrap gap-2">
    {links.filter(([href])=>href!=="/inventory/valuation" || permissions.includes(PERMISSIONS.INVENTORY_READ_COSTS)).map(([href,label])=>
      <Link key={href} href={href} aria-current={href===current?"page":undefined}
        className={href===current?"rounded-lg bg-primary px-3 py-2 font-medium text-surface":"rounded-lg border border-border px-3 py-2 hover:bg-primary-soft"}>{label}</Link>)}
  </nav>;
}
