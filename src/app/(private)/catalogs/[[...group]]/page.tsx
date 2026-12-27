import { Suspense } from "react";
import { notFound, unstable_rethrow } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Boxes, Coins, FolderTree, Ruler, Tags, Warehouse } from "lucide-react";
import { Help } from "@/components/help/Help";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { Alert } from "@/components/ui/Alert";
import { CatalogDirectory } from "@/components/catalogs/CatalogDirectory";
import { groups, type Group } from "@/constants/catalogs";
import { requirePrivatePage } from "@/server/auth/private-page";

export const metadata = { title: "Catálogos" };
type Props = { params: Promise<{ group?: string[] }> };

export default function CatalogsPage({ params }: Props) {
  return <Suspense fallback={<p role="status" className="m-auto p-6">Verificando sesión…</p>}>
    <Directory params={params} />
  </Suspense>;
}

const icons = {
  "units-of-measure": Ruler, "product-categories": Boxes, warehouses: Warehouse,
  "supplier-categories": Tags, currencies: Coins, "expense-categories": FolderTree,
};

async function Directory({ params }: Props) {
  let access;
  try {
    access = await requirePrivatePage("/catalogs");
  } catch (error) {
    unstable_rethrow(error);
    return <main className="m-auto p-6"><Alert variant="error" role="alert">No se pudo verificar la sesión.</Alert>
      <Link href="/catalogs" className="text-primary underline">Volver a consultar</Link></main>;
  }
  const { group = [] } = await params;
  if (group.length > 1 || (group.length && !Object.hasOwn(groups, group[0]))) notFound();
  return (
    <PrivateLayout navigation={access.navigation} name={access.user.firstName + " " + access.user.lastName}>
      {group.length ? <CatalogDirectory key={group[0]} group={group[0] as Group} /> : (
        <section className="grid gap-5">
          <div><h1 className="text-2xl font-semibold tracking-tight">Catálogos</h1>
          <Help topic="catalogs" />
            <p className="mt-1 text-secondary">Selecciona el catálogo que deseas consultar o administrar.</p></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(Object.keys(groups) as Group[]).map(key => {
              const Icon = icons[key];
              return <Link key={key} href={"/catalogs/" + key}
                className="flex items-center gap-4 rounded-xl border border-border bg-surface p-5 font-semibold hover:border-primary">
                <Icon className="size-10 shrink-0 rounded-lg bg-primary-soft p-2 text-primary" aria-hidden />
                {groups[key]}<ArrowRight className="ml-auto size-4 shrink-0 text-secondary" aria-hidden />
              </Link>;
            })}
          </div>
        </section>
      )}
    </PrivateLayout>
  );
}
