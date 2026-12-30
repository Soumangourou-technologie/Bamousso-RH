import { describe, expect, it } from '@jest/globals';
import type { Payment } from '@prisma/client';
import { eligibility } from '../controllers/refund.controller.js';

const purchase = { status: 'SUCCESS', paidAt: new Date('2027-01-04T10:00:00Z'),
  kind: 'SUBSCRIPTION', billingCycle: 'MONTHLY', currency: 'XOF', externalId: 'merchant-id' } as Payment;
const before = new Date('2027-01-18T09:59:59Z');
describe('Garantie du premier paiement', () => {
  it('mesure les 14 jours à partir du paiement confirmé', () => {
    expect(eligibility(purchase, before).eligible).toBe(true);
    expect(eligibility(purchase, new Date('2027-01-18T10:00:00Z')).eligible).toBe(false);
  });
  it.each([{ kind: 'ADD_ON' }, { billingCycle: 'YEARLY' }, { status: 'PENDING' },
    { status: 'REFUNDED' }, { paidAt: null }, { externalId: null }])('écarte %j', override => {
    expect(eligibility({ ...purchase, ...override }, before).eligible).toBe(false);
  });
});
