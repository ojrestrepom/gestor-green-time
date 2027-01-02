"use client";

import { usePathname,useRouter } from "next/navigation";
import { useEffect,useRef,type ReactNode } from "react";

export function InventoryFilters({children}:{children:ReactNode}) {
  const path = usePathname();
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  function apply(form:HTMLFormElement, field?:string) {
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    for (const [name,value] of new FormData(form)) {
      if (typeof value==="string" && value.trim() && !(name==="location" && field==="warehouse")) params.set(name,value.trim());
    }
    const navigate = ()=>router.replace(path+"?"+params.toString(),{scroll:false});
    if (field==="search") timer.current = setTimeout(navigate,250);
    else navigate();
  }
  return <form className="inventory-filters grid items-end gap-4 rounded-xl border border-border bg-surface p-5 sm:grid-cols-2 xl:grid-cols-3"
    onClick={event=>{
      if (event.target instanceof Element && event.target.closest("[data-clear-inventory-filters]")) {
        clearTimeout(timer.current);
        const search = event.currentTarget.elements.namedItem("search");
        if (search instanceof HTMLInputElement) search.value="";
      }
    }}
    onSubmit={event=>{event.preventDefault();apply(event.currentTarget);}}
    onChange={event=>{
      const target:EventTarget=event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) {
        if (target.name==="warehouse") {
          const locations=event.currentTarget.elements.namedItem("location");
          if (locations instanceof HTMLSelectElement) locations.value="";
        }
        apply(event.currentTarget,target.name);
      }
    }}>{children}</form>;
}
