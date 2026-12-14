import { expect, test } from "bun:test";
import { locale, setLocale, t } from "~/i18n";
import { dictionary as english } from "~/i18n/en";
import { dictionary as russian } from "~/i18n/ru";

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, nested]) =>
    flattenKeys(nested, prefix ? `${prefix}.${key}` : key),
  );
}

test("switches setup translations between Russian and English", () => {
  setLocale("ru");
  expect(locale()).toBe("ru");
  expect(t("toolbar.reportIssue")).toBe("Сообщить об ошибке");

  setLocale("en");
  expect(locale()).toBe("en");
  expect(t("toolbar.reportIssue")).toBe("Report an issue");

  setLocale("ru");
});

test("both locales expose exactly the same translation keys", () => {
  const russianKeys = flattenKeys(russian).sort();
  const englishKeys = flattenKeys(english).sort();

  expect(englishKeys).toEqual(russianKeys);
});
