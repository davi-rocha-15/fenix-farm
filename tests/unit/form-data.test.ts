import { moneyCents, quantity } from "@/lib/form-data";

const f = (v: string) => {
  const d = new FormData();
  d.set("x", v);
  return d;
};

test("money in pt-BR formats becomes cents", () => {
  expect(moneyCents(f("R$ 1.234,56"), "x", "Valor")).toBe(123456);
  expect(moneyCents(f("89,9"), "x", "Valor")).toBe(8990);
  expect(moneyCents(f("50"), "x", "Valor")).toBe(5000);
  expect(moneyCents(f("12.34"), "x", "Valor")).toBe(1234);
  expect(() => moneyCents(f("abc"), "x", "Valor")).toThrow("Valor: valor inválido");
});

test("quantity accepts comma decimals and refuses zero", () => {
  expect(quantity(f("12,37"), "x", "Gramas")).toBe("12.37");
  expect(() => quantity(f("0"), "x", "Gramas")).toThrow(/maior que zero/);
  expect(() => quantity(f("1,2345"), "x", "Gramas")).toThrow();
});
