import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PERMISSIONS } from "@/constants/permissions";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { ValuationEditor } from "@/components/inventory/ValuationEditor";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { AppError } from "@/server/errors/app-error";
import { valuationManagement } from "@/server/services/valuation-management.service";

export const metadata = {title:"Gestionar valoración"};
type Props = {params:Promise<{id:string}>};

export default function Page(props:Props) {
  return <Suspense fallback={<p role="status">Consultando valoración…</p>}><Management {...props}/></Suspense>;
}

async function Management({params}:Props) {
  const access = await requirePrivatePage("/inventory",PERMISSIONS.INVENTORY_MANAGE_COSTS);
  if (!access.permissions.includes(PERMISSIONS.INVENTORY_READ_COSTS)) notFound();
  const {id} = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const data = await valuationManagement(db,new Headers(await headers()),id.toLowerCase()).catch(error=>{
    if (error instanceof AppError && [403,404].includes(error.statusCode)) notFound();
    throw error;
  });
  return <PrivateLayout navigation={access.navigation} name={access.user.firstName+" "+access.user.lastName}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current="/inventory/valuation" permissions={access.permissions}/>
      <ValuationEditor key={data.value.id+":"+data.value.version} data={data}/>
    </section>
  </PrivateLayout>;
}
