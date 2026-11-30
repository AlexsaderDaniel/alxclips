"use client";

import { useSyncExternalStore } from "react";
import { countryOptions } from "@/lib/countries";

const never = () => () => undefined;

/** Seletor de país, com "Prefiro não dizer" (o país é opcional). */
export function CountrySelect({ className, ...select }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  // a lista só existe no navegador: o Node e o navegador dão nomes (e ordem) diferentes a alguns países
  const browser = useSyncExternalStore(never, () => true, () => false);
  return (
    <select autoComplete="country" {...select} className={className}>
      <option value="">Prefiro não dizer</option>
      {browser && countryOptions().map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select>
  );
}
