import type { BambuPrinterAdapter } from '../../types/adapters';
import type { BambuPrinterId, BambuPrinterState, UploadedPlate } from '../../types/workshop';
import { apiRequest } from './apiClient';

export const apiBambuAdapter: BambuPrinterAdapter & {
  listPlates: () => Promise<UploadedPlate[]>;
  uploadPlate: (formData: FormData) => Promise<UploadedPlate>;
  deletePlate: (plateId: string) => Promise<void>;
} = {
  async getPrinters(refresh = false): Promise<BambuPrinterState[]> {
    const query = refresh ? '?refresh=true' : '';
    return apiRequest<BambuPrinterState[]>(`/api/workshop/printers${query}`);
  },

  async listPlates(): Promise<UploadedPlate[]> {
    return apiRequest<UploadedPlate[]>('/api/workshop/plates');
  },

  async uploadPlate(formData: FormData): Promise<UploadedPlate> {
    return apiRequest<UploadedPlate>('/api/workshop/plates/upload', {
      method: 'POST',
      body: formData,
    });
  },

  async deletePlate(plateId: string): Promise<void> {
    await apiRequest(`/api/workshop/plates/${plateId}`, {
      method: 'DELETE',
    });
  },

  async startRestockPlate(
    printerId: BambuPrinterId,
    plateId: string,
    plateClearConfirmed: boolean,
    options?: { amsTrayIndex?: number; uploadedPlateId?: string }
  ) {
    return apiRequest<{ jobId: string }>('/api/workshop/restock', {
      method: 'POST',
      body: JSON.stringify({
        printerId,
        plateId,
        plateClearConfirmed,
        amsTrayIndex: options?.amsTrayIndex,
        uploadedPlateId: options?.uploadedPlateId,
      }),
    });
  },
};
