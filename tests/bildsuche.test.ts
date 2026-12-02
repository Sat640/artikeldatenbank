import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreWebImage, type WebImage } from "../src/lib/imagescore";

const img = (p: Partial<WebImage>): WebImage => ({
  url: "https://x/" + Math.random(),
  thumb: "",
  title: "",
  domain: "shop.de",
  pageUrl: "",
  width: 800,
  height: 800,
  position: 5,
  provider: "Google",
  ...p,
});

test("passendes Bild (Marke, Name, Menge) schlägt Google-Platz 1", () => {
  const want = { ean: "5039362200297", name: "Beer", brand: "Origin", quantity: "330 ml" };
  const first = img({ title: "Craft Lager Sixpack", position: 1 });
  const right = img({ title: "Origin Beer 330ml Flasche", position: 6 });
  const wrongSize = img({ title: "Origin Beer 500ml Dose", position: 2 });
  assert.ok(scoreWebImage(right, want) > scoreWebImage(first, want));
  assert.ok(scoreWebImage(right, want) > scoreWebImage(wrongSize, want));
});

test("EAN im Titel/Link zählt, winzige Bilder und Pinterest werden abgewertet", () => {
  const want = { ean: "5039362200297", name: "", brand: "", quantity: "" };
  const withEan = img({ title: "Artikel 5039362200297", position: 4 });
  const tiny = img({ title: "Artikel 5039362200297", position: 1, width: 120, height: 120 });
  const pin = img({ title: "Artikel 5039362200297", position: 1, domain: "pinterest.com" });
  assert.ok(scoreWebImage(withEan, want) > scoreWebImage(img({ position: 1 }), want));
  assert.ok(scoreWebImage(withEan, want) > scoreWebImage(tiny, want));
  assert.ok(scoreWebImage(withEan, want) > scoreWebImage(pin, want));
});
