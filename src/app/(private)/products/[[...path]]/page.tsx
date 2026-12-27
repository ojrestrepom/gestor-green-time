import { Suspense } from "react";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { ProductDirectory } from "@/components/products/ProductDirectory";
import { Alert } from "@/components/ui/Alert";
import { requirePrivatePage } from "@/server/auth/private-page";

export const metadata = { title: "Productos" };
type Props = { params: Promise<{ path?: string[] }> };

export default function ProductsPage({ params }: Props) {
  return <Suspense fallback={<p className="m-auto p-6" role="status">Verificando sesión…</p>}>
    <Directory params={params} />
  </Suspense>;
}

async function Directory({ params }: Props) {
  let access;
  try {
    access = await requirePrivatePage("/products");
  } catch (error) {
    unstable_rethrow(error);
    return <main className="m-auto p-6"><Alert variant="error" role="alert">No se pudo verificar la sesión.</Alert>
      <Link href="/products" className="text-primary underline">Volver a consultar</Link></main>;
  }
  const { path = [] } = await params;
  if (path.length > 1 || (path.length && !z.uuid().safeParse(path[0]).success)) notFound();
  return <PrivateLayout navigation={access.navigation} name={access.user.firstName + " " + access.user.lastName}>
    <ProductDirectory key={path[0] ?? "list"} id={path[0]} />
  </PrivateLayout>;
}
