import { z } from 'zod';

const label = z.string().trim().min(1).max(200);
const ncc = z.string().trim().toUpperCase().regex(/^\d{7}[A-Z]$/);

export const fneSubmission = z.strictObject({
  confirmed: z.literal(true),
  template: z.enum(['B2B', 'B2C']),
  clientNcc: ncc.optional(),
  clientCompanyName: label,
  clientPhone: z.string().trim().regex(/^\+?[0-9]{8,15}$/),
  clientEmail: z.email().max(254),
  items: z.array(z.strictObject({
    id: z.uuid(),
    description: label,
    exemption: z.enum(['TVAC', 'TVAD']).optional(),
  })).min(1),
}).refine(data => data.template === 'B2B' ? !!data.clientNcc : !data.clientNcc);

const secureUrl = z.url().refine(value => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
});

const companyConfig = z.strictObject({
  apiKey: z.string().trim().regex(/^[!-~]+$/),
  ncc,
  establishment: label,
  pointOfSale: label,
});

export function getFneConfig(companyId: string) {
  if (process.env.FNE_ENABLED !== 'true') return null;
  try {
    const parsedUrl = secureUrl.parse(process.env.FNE_API_BASE_URL);
    const baseUrl = new URL(parsedUrl);
    if (baseUrl.search || baseUrl.hash) return null;
    const companies = z.record(z.string(), companyConfig).parse(JSON.parse(process.env.FNE_COMPANY_CONFIG ?? '{}'));
    if (!Object.prototype.hasOwnProperty.call(companies, companyId)) return null;
    return { ...companies[companyId], url: `${baseUrl.href.replace(/\/+$/, '')}/external/invoices/sign` };
  } catch {
    return null;
  }
}

const paymentMethods = new Map([
  ['CASH', 'cash'],
  ['MOBILE_MONEY', 'mobile-money'],
  ['CARD', 'card'],
  ['BANK_TRANSFER', 'transfer'],
]);

type Sale = {
  paymentMethod: string;
  totalHT: number;
  totalVAT: number;
  totalTTC: number;
  items: {
    id: string;
    quantity: number;
    unitPrice: number;
    vatRate: number;
    totalLineTTC: number;
  }[];
};

function matchesAmount(expected: number, recorded: number) {
  return Number.isFinite(expected) && Math.abs(expected - recorded) < 0.000001;
}

export function buildFneRequest(
  sale: Sale,
  input: z.infer<typeof fneSubmission>,
  config: Pick<z.infer<typeof companyConfig>, 'establishment' | 'pointOfSale'>,
) {
  const paymentMethod = paymentMethods.get(sale.paymentMethod);
  if (!paymentMethod) return null;
  const entries = new Map(input.items.map(item => [item.id, item]));
  if (entries.size !== sale.items.length || entries.size !== input.items.length) return null;

  let totalHT = 0;
  let totalVAT = 0;
  const items = [];
  for (const line of sale.items) {
    const entry = entries.get(line.id);
    if (!entry || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 ||
        !Number.isFinite(line.unitPrice) || line.unitPrice <= 0) return null;
    let tax: string | undefined;
    if (line.vatRate === 0) tax = entry.exemption;
    if (line.vatRate !== 0 && !entry.exemption) {
      if (line.vatRate === 18) tax = 'TVA';
      if (line.vatRate === 9) tax = 'TVAB';
    }
    if (!tax) return null;
    const subtotal = line.unitPrice * line.quantity;
    const vat = subtotal * (line.vatRate / 100);
    if (!matchesAmount(subtotal + vat, line.totalLineTTC)) return null;
    totalHT += subtotal;
    totalVAT += vat;
    items.push({ taxes: [tax], description: entry.description, quantity: line.quantity, amount: line.unitPrice });
  }

  if (!matchesAmount(totalHT, sale.totalHT) || !matchesAmount(totalVAT, sale.totalVAT) ||
      !matchesAmount(totalHT + totalVAT, sale.totalTTC)) return null;

  return {
    invoiceType: 'sale',
    paymentMethod,
    template: input.template,
    isRne: false,
    ...(input.clientNcc ? { clientNcc: input.clientNcc } : {}),
    clientCompanyName: input.clientCompanyName,
    clientPhone: input.clientPhone,
    clientEmail: input.clientEmail,
    establishment: config.establishment,
    pointOfSale: config.pointOfSale,
    items,
  };
}

const signedInvoice = z.object({
  ncc,
  reference: label,
  token: secureUrl,
  balance_sticker: z.number().int().min(0).max(2147483647).optional(),
  invoice: z.object({ id: z.uuid() }),
});

export async function sendFneRequest(
  config: NonNullable<ReturnType<typeof getFneConfig>>,
  request: NonNullable<ReturnType<typeof buildFneRequest>>,
) {
  try {
    const response = await fetch(config.url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    if (response.status === 400 || response.status === 401) {
      const rejection = z.object({
        statusCode: z.literal(response.status),
        message: z.string().min(1),
      }).safeParse(await response.json());
      if (rejection.success) return { status: 'REJECTED' } as const;
    }
    if (response.status === 200 || response.status === 201) {
      const data = signedInvoice.parse(await response.json());
      if (data.ncc === config.ncc) {
        return {
          status: 'ISSUED',
          reference: data.reference,
          dgiInvoiceId: data.invoice.id,
          verificationUrl: data.token,
          stickerBalance: data.balance_sticker,
          issuedAt: new Date(),
        } as const;
      }
    }
  } catch {
    // A lost or unusable response may follow an invoice already issued by the DGI.
  }
  return { status: 'REVIEW_REQUIRED' } as const;
}
