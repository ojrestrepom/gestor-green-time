import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { InitialInventory } from "@/components/inventory/InitialInventory";
import { PERMISSIONS } from "@/constants/permissions";
import { requirePrivatePage } from "@/server/auth/private-page";

export const metadata = { title: "Inventario inicial" };
type Props = { params: Promise<{ path?: string[] }> };

export default function InitialPage({ params }: Props) {
  return <Suspense fallback={<p className="m-auto p-6" role="status">Verificando sesión…</p>}>
    <Directory params={params} />
  </Suspense>;
}

async function Directory({ params }: Props) {
  const { path = [] } = await params;
  const target = path[0];
  if (path.length > 1 || (target && target !== "new" && !z.uuid().safeParse(target).success)) notFound();
  const access = await requirePrivatePage("/inventory",target === "new" ? PERMISSIONS.INVENTORY_MANAGE_INITIAL : undefined);
  return <PrivateLayout navigation={access.navigation} name={access.user.firstName+" "+access.user.lastName}>
    <div className="mb-4"><InventoryNav current="/inventory/initial" permissions={access.permissions}/></div>
    <InitialInventory key={target ?? "list"} target={target} />
  </PrivateLayout>;
}
