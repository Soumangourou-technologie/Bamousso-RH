import { Router } from 'express';
import { initiatePayment, handleWebhook, confirmPayment } from '../controllers/payment.controller.js';

import { authenticateBilling, authorize } from '../middleware/auth.js';
const router = Router();

router.post('/initiate', authenticateBilling, authorize(['COMPANY_ADMIN']), initiatePayment);
router.post('/webhook', handleWebhook);
router.get('/confirm/:token', confirmPayment);
router.get('/confirm/by-company/:companyId', confirmPayment);

export default router;
