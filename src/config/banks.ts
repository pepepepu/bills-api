import type { CreditCardBank } from "../schemas/creditCard.schema.js";

const BANK_NAMES: Record<CreditCardBank, string> = {
  nubank: "Nubank",
  mercado_pago: "Mercado Pago",
  picpay: "PicPay",
  inter: "Inter",
  meliuz: "Méliuz",
  caixa: "Caixa",
  banco_do_brasil: "Banco do Brasil",
  bradesco: "Bradesco",
  itau: "Itaú",
  santander: "Santander",
  c6: "C6 Bank",
  neon: "Neon",
  pagbank: "PagBank",
  will: "Will Bank",
  btg: "BTG Pactual",
  xp: "XP",
  outro: "do cartão",
};

export const bankName = (bank: string) =>
  BANK_NAMES[bank as CreditCardBank] ?? BANK_NAMES.outro;
