import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CountrySelect } from "../components/country-select";
import { Flag } from "../components/ui/flag";
import { countryName, countryOptions, isCountry } from "../lib/countries";

describe("país da pessoa", () => {
  it("a lista tem os países em português, com o Brasil primeiro e o resto em ordem", () => {
    const list = countryOptions();
    expect(list.length).toBeGreaterThan(240);
    expect(list[0]).toEqual(["BR", "Brasil"]);
    expect(list.map(([, n]) => n).slice(1)).toEqual(list.map(([, n]) => n).slice(1).sort((a, b) => a.localeCompare(b, "pt-BR")));
    expect([countryName("PT"), countryName("US")]).toEqual(["Portugal", "Estados Unidos"]);
  });

  it("só aceita código que está na lista", () => {
    expect([isCountry("BR"), isCountry("br"), isCountry("ZZ"), isCountry(""), isCountry(55), isCountry("fi fi-br")]).toEqual([true, false, false, false, false, false]);
  });

  it("o servidor não escreve a lista: o Node e o navegador dão nomes diferentes a alguns países e a tela quebrava", () => {
    const html = renderToStaticMarkup(createElement(CountrySelect));
    expect(html.match(/<option/g)).toHaveLength(1);
    expect(html).toContain("Prefiro não dizer");
  });

  it("a bandeira diz o nome para quem não a vê", () => {
    const html = renderToStaticMarkup(createElement(Flag, { code: "PT" }));
    for (const t of ['class="fi fi-pt', 'role="img"', 'aria-label="Portugal"']) expect(html).toContain(t);
  });
});
