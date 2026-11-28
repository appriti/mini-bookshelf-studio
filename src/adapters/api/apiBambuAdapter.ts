import type { BambuPrinterAdapter } from '../../types/adapters';
import type { BambuPrinterId, BambuPrinterState } from '../../types/workshop';
import { mockBambuAdapter } from '../mock/mockBambuAdapter';
import { apiRequest } from './apiClient';

export const apiBambuAdapter: BambuPrinterAdapter = {
  async getPrinters(): Promise<BambuPrinterState[]> {
    try {
      return await apiRequest<BambuPrinterState[]>('/api/workshop/printers');
    } catch {
      return mockBambuAdapter.getPrinters();
    }
  },

  async startRestockPlate(
    printerId: BambuPrinterId,
    plateId: string,
    plateClearConfirmed: boolean
  ) {
    try {
      return await apiRequest<{ jobId: string }>('/api/workshop/restock', {
        method: 'POST',
        body: JSON.stringify({ printerId, plateId, plateClearConfirmed }),
      });
    } catch {
      return mockBambuAdapter.startRestockPlate(printerId, plateId, plateClearConfirmed);
    }
  },
};
