import { formatQuantity } from "./presentation";

export function LocationStock({locations,unit}:{
  locations:readonly {id:string;warehouse:string;location:string;quantity:string|null}[];
  unit:string;
}) {
  return <div className="overflow-x-auto rounded-xl border border-border">
    <table className="w-full text-left text-sm">
      <thead className="bg-background text-secondary"><tr>{["Bodega","Ubicación","Saldo","Estado"].map(label=><th key={label} scope="col" className={"p-3 "+(label==="Saldo"?"text-right":"")}>{label}</th>)}</tr></thead>
      <tbody>{locations.map(place=><tr key={place.id} className="border-t border-border">
        <td className="p-3">{place.warehouse}</td><td className="p-3">{place.location}</td>
        <td className="whitespace-nowrap p-3 text-right tabular-nums">{place.quantity===null?"—":formatQuantity(place.quantity)+" "+unit}</td>
        <td className="whitespace-nowrap p-3">{place.quantity===null?"Pendiente de conteo":/^0+(\.0+)?$/.test(place.quantity)?"Sin existencias":"Con existencias"}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}
