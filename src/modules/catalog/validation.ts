import { z } from "zod";

// Shared by the server functions and the admin forms (messages in pt-BR).

const optionalDecimal = (label: string, scale: number) =>
  z
    .union([z.string(), z.number()])
    .nullish()
    .transform((v, ctx) => {
      if (v === null || v === undefined || String(v).trim() === "") return null;
      const text = String(v).trim().replace(",", ".");
      if (!new RegExp(`^\\d+(\\.\\d{1,${scale}})?$`).test(text)) {
        ctx.addIssue({ code: "custom", message: `${label}: número inválido (até ${scale} casas decimais)` });
        return z.NEVER;
      }
      return text;
    });

const optionalText = z
  .string()
  .nullish()
  .transform((v) => (v == null || v.trim() === "" ? null : v.trim()));

const code = z
  .string({ error: "Informe o código" })
  .trim()
  .min(1, "Informe o código")
  .max(40, "Código muito longo")
  .transform((v) => v.toUpperCase());

const name = z.string({ error: "Informe o nome" }).trim().min(1, "Informe o nome").max(120, "Nome muito longo");

export const MATERIAL_KINDS = ["filament", "packaging", "tool", "accessory", "print_supply", "other"] as const;
export const MATERIAL_UNITS = ["g", "un", "ml", "m"] as const;

export const KIND_LABELS: Record<(typeof MATERIAL_KINDS)[number], string> = {
  filament: "Filamentos",
  packaging: "Embalagens",
  tool: "Ferramentas",
  accessory: "Acessórios",
  print_supply: "Complementares",
  other: "Outros",
};

export const materialInput = z
  .object({
    sku: code,
    name,
    kind: z.enum(MATERIAL_KINDS, { error: "Tipo de insumo inválido" }),
    unit: z.enum(MATERIAL_UNITS, { error: "Unidade inválida" }).optional(),
    minQuantity: optionalDecimal("Mínimo", 3),
    filamentType: optionalText,
    colorName: optionalText,
    colorHex: optionalText.refine((v) => v === null || /^#[0-9a-fA-F]{6}$/.test(v), "Cor: use o formato #RRGGBB"),
    brand: optionalText,
    spoolNetGrams: optionalDecimal("Gramas do rolo", 3),
    emptySpoolGrams: optionalDecimal("Peso do carretel vazio", 3),
  })
  .transform((m, ctx) => {
    if (m.kind === "filament") {
      if (!m.filamentType) ctx.addIssue({ code: "custom", message: "Informe o tipo do filamento (PLA, PETG…)", path: ["filamentType"] });
      return {
        ...m,
        unit: "g" as const,
        spoolNetGrams: m.spoolNetGrams ?? "1000",
        colorHex: m.colorHex?.toLowerCase() ?? null,
      };
    }
    if (!m.unit) ctx.addIssue({ code: "custom", message: "Informe a unidade", path: ["unit"] });
    return {
      ...m,
      unit: m.unit ?? "un",
      filamentType: null,
      colorName: null,
      colorHex: null,
      spoolNetGrams: null,
      emptySpoolGrams: null,
    };
  });

export type MaterialInput = z.input<typeof materialInput>;
export type MaterialData = z.output<typeof materialInput>;

export const productInput = z.object({
  sku: code,
  name,
  description: optionalText,
  category: optionalText,
});

export type ProductInput = z.input<typeof productInput>;

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos";
}
