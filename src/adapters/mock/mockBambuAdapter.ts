import type { BambuPrinterAdapter } from '../../types/adapters';
import type { BambuPrinterId, BambuPrinterState, RestockPlate } from '../../types/workshop';

export const RESTOCK_PLATES: RestockPlate[] = [
  {
    id: 'mixed-jar',
    title: 'Mixed Jar Restock',
    subtitle: 'Everyday blend for your book blanks jar',
    countsByPrinter: {
      'a1-mini': { total: 18, thin: 4, standard: 10, brick: 4, estHours: '~5h 20m' },
      p1s: { total: 30, thin: 7, standard: 16, brick: 7, estHours: '~7h 10m' },
    },
  },
  {
    id: 'standard-only',
    title: 'Standard Blanks Only',
    subtitle: '250–450 page everyday fiction size (12 mm)',
    countsByPrinter: {
      'a1-mini': { total: 20, thin: 0, standard: 20, brick: 0, estHours: '~5h 45m' },
      p1s: { total: 32, thin: 0, standard: 32, brick: 0, estHours: '~7h 30m' },
    },
  },
  {
    id: 'brick-only',
    title: 'Thick "Brick" Blanks',
    subtitle: '450+ page epic fantasy & romance size (16 mm)',
    countsByPrinter: {
      'a1-mini': { total: 14, thin: 0, standard: 0, brick: 14, estHours: '~5h 10m' },
      p1s: { total: 22, thin: 0, standard: 0, brick: 22, estHours: '~6h 50m' },
    },
  },
];

let mockPrinters: BambuPrinterState[] = [
  {
    id: 'a1-mini',
    model: 'a1-mini',
    name: 'Bambu A1 Mini',
    roleLabel: 'Primary Desk Printer',
    bedSizeLabel: '180 × 180 mm',
    status: 'ready',
    statusLabel: 'A1 Mini is ready',
    filamentLabel: 'Matte Ivory PLA',
    nozzleDiameter: '0.4',
    telemetryLive: false,
  },
  {
    id: 'p1s',
    model: 'p1s',
    name: 'Bambu P1S',
    roleLabel: 'Secondary High-Capacity',
    bedSizeLabel: '256 × 256 mm',
    status: 'ready',
    statusLabel: 'P1S is ready',
    filamentLabel: 'Warm Bone PLA',
    nozzleDiameter: '0.4',
    telemetryLive: false,
  },
];

export const mockBambuAdapter: BambuPrinterAdapter = {
  async getPrinters(): Promise<BambuPrinterState[]> {
    return mockPrinters.map((p) => ({ ...p }));
  },

  async startRestockPlate(
    printerId: BambuPrinterId,
    plateId: string,
    plateClearConfirmed: boolean,
    _options?: { amsTrayIndex?: number; uploadedPlateId?: string }
  ) {
    if (!plateClearConfirmed) {
      throw new Error('Build plate safety check is required before starting.');
    }
    const target = mockPrinters.find((p) => p.id === printerId);
    if (!target || target.status !== 'ready') {
      throw new Error('Printer is not currently ready.');
    }
    const plate = RESTOCK_PLATES.find((p) => p.id === plateId);
    mockPrinters = mockPrinters.map((p) =>
      p.id === printerId
        ? {
            ...p,
            status: 'printing',
            statusLabel: `Printing ${plate?.title ?? 'Blanks'}`,
            activePlateTitle: plate?.title ?? 'Restock Plate',
            progressPercent: 12,
            etaMinutes: 280,
          }
        : p
    );
    return { jobId: `bambu-${Date.now().toString().slice(-5)}` };
  },
};
