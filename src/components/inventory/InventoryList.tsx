import Link from "next/link";
import { Package, Search } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { Input } from "@/components/ui/Input";
import { fileUrl } from "@/services/products.service";

export function ListHeading({title,children}:{title:string;children?:ReactNode}) {
  return <header className="flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    {children && <div className="print-hidden flex flex-wrap gap-2">{children}</div>}
  </header>;
}

export function InventorySearch({label,value,placeholder}:{label:string;value:string;placeholder?:string}) {
  return <label>{label}<span className="relative">
    <Search className="absolute left-3 top-3 size-4 text-secondary" aria-hidden/>
    <Input name="search" type="search" className="pl-10 font-normal" maxLength={254} defaultValue={value}
      placeholder={placeholder??"Nombre, código actual o anterior"}/>
  </span></label>;
}

export function ProductIdentity({code,name,id,image}:{code:string;name:string;id?:string;image?:string|null}) {
  return <div className="flex min-w-40 items-center gap-3">
    {id && image ? <Image src={fileUrl(id,image)+"&thumbnail=1"} width={48} height={48} alt="" unoptimized className="size-12 shrink-0 rounded-lg object-cover"/> :
      <Package aria-hidden className="size-12 shrink-0 rounded-lg bg-background p-3 text-secondary"/>}
    <div><p className="font-semibold">{name}</p><p className="whitespace-nowrap text-sm text-secondary">{code}</p></div>
  </div>;
}

export function ClearInventoryFilters({href}:{href:React.ComponentProps<typeof Link>["href"]}) {
  return <Link href={href} data-clear-inventory-filters className="inline-flex min-h-10 items-center rounded-lg border border-muted-foreground bg-surface px-3 font-medium text-primary hover:bg-primary-soft">Limpiar filtros</Link>;
}

export function ListPagination({page,more,total,href}:{
  page:number;more:boolean;total:number;href:(page:number)=>React.ComponentProps<typeof Link>["href"];
}) {
  const link = "inline-flex min-h-10 items-center rounded-lg border border-muted-foreground bg-surface px-3 font-medium text-primary hover:bg-primary-soft";
  return <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3 text-sm text-secondary">
    <span>{total} {total===1?"resultado":"resultados"} · Página {page}</span>
    <div className="flex gap-2">
      {page>1 && <Link href={href(page-1)} className={link}>Anterior</Link>}
      {more && <Link href={href(page+1)} className={link}>Siguiente</Link>}
    </div>
  </nav>;
}
